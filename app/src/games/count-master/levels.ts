/*
 * Campaign data for count-master. Levels 1-100 are the handcrafted runs from
 * Gaming/count-master.js (ported verbatim); 101+ hands off to the legacy
 * seeded endless generator in logic.ts.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  type BossType,
  CAMPAIGN_TOTAL,
  type CountMasterLevel,
  type LevelMods,
  START_CROWD,
  endlessLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

interface LegacyLevelDef {
  name: string;
  gates: string[];
  enemies?: Array<[number, number, string]>;
  obstacles?: Array<[number, string]>;
  boss: number;
  bossType?: BossType;
  mods?: Partial<LevelMods>;
}

/** Legacy `lv()`: one curated run with defaults for the optional fields. */
function lv(def: LegacyLevelDef): CountMasterLevel {
  const boss = Math.max(6, Math.floor(def.boss));
  return {
    name: def.name,
    gates: def.gates.slice(),
    enemies: (def.enemies ?? []).map((entry) => [entry[0], entry[1], entry[2]] as [number, number, string]),
    obstacles: (def.obstacles ?? []).map((entry) => [entry[0], entry[1]] as [number, string]),
    boss,
    bossType: def.bossType ?? "shadow",
    mods: { start: START_CROWD, speed: 1, time: 120, ...def.mods },
    target: { type: "boss", crowd: boss + 1 },
  };
}

/* Ported verbatim from Gaming/count-master.js (100 handcrafted runs). */
const LEGACY_LEVELS: readonly CountMasterLevel[] = [
  /* Tier 1 (1-10): orientation - 8 gates, wide margins, few enemies. */
  lv({ name: "First Steps", boss: 40, bossType: "fire", mods: { speed: 0.95, time: 90 }, gates: ["+6|-2", "+4|-2", "x2|-2", "+6|-3", "+8|-4", "x2|/2", "+10|-5", "+8|-6"] }),
  lv({ name: "Warm Up", boss: 55, bossType: "shadow", mods: { speed: 0.96, time: 90 }, gates: ["+5|-2", "+6|-3", "x2|-2", "+8|-4", "+6|-3", "x2|/2", "+10|-5|sword", "+12|-6"] }),
  lv({ name: "Side Step", boss: 65, bossType: "ice", mods: { speed: 0.97, time: 90 }, gates: ["+6|-3", "+8|-4", "x2|/2", "+10|-5", "+8|-4", "x2|-3", "+12|-6", "+14|-7"], obstacles: [[2, "hammer"]] }),
  lv({ name: "First Squad", boss: 72, bossType: "fire", mods: { speed: 0.98, time: 90 }, gates: ["+8|-4", "+6|-3", "x2|/2", "+10|-5", "+12|-6", "x2|-4", "+8|-5", "+16|-8"], enemies: [[4, 8, "melee"]] }),
  lv({ name: "Hammer Lane", boss: 80, bossType: "shadow", mods: { speed: 0.98, time: 90 }, gates: ["+8|-4", "+10|-5", "x2|-3", "+12|-6", "x2|/2", "+10|-5", "+14|-7", "+12|-8"], enemies: [[3, 10, "melee"]], obstacles: [[5, "spinner"]] }),
  lv({ name: "Shield Line", boss: 88, bossType: "ice", mods: { speed: 0.99, time: 88 }, gates: ["+10|-5", "+8|-4", "x2|/2|bow", "+12|-6", "+10|-5", "x2|-4", "+14|-7", "+16|-8"], enemies: [[5, 12, "armored"]], obstacles: [[1, "hammer"]] }),
  lv({ name: "Double Trouble", boss: 95, bossType: "fire", mods: { speed: 1, time: 86 }, gates: ["+9|-4", "+12|-6", "x2|-4", "+10|-5", "x2|/2", "+14|-7", "+12|-6", "+18|-9"], enemies: [[2, 10, "ranged"], [6, 12, "melee"]], obstacles: [[4, "hammer"]] }),
  lv({ name: "Spinner Alley", boss: 102, bossType: "shadow", mods: { speed: 1, time: 84 }, gates: ["+10|-5", "+12|-6", "x2|/2", "+14|-7", "+10|-5", "x2|-5|magic", "+16|-8", "+14|-7"], enemies: [[3, 14, "armored"]], obstacles: [[5, "spinner"]] }),
  lv({ name: "Cross Fire", boss: 108, bossType: "ice", mods: { speed: 1.01, time: 82 }, gates: ["+12|-6", "+10|-5", "x2|-4", "+14|-7", "x2|/2", "+12|-6", "+18|-9", "+16|-8"], enemies: [[2, 12, "ranged"], [5, 14, "melee"]], obstacles: [[7, "hammer"]] }),
  lv({ name: "Gate Keeper", boss: 118, bossType: "fire", mods: { speed: 1.02, time: 80 }, gates: ["+12|-6", "+14|-7", "x2|/2", "+16|-8", "x2|-5", "+12|-6", "+20|-10", "+18|-9"], enemies: [[3, 16, "armored"], [6, 14, "melee"]], obstacles: [[1, "spinner"]] }),

  /* Tier 2 (11-20): 9 gates, 2-3 enemies, paired traps. */
  lv({ name: "Steel Yard", boss: 126, bossType: "shadow", mods: { speed: 1.02, time: 80 }, gates: ["+12|-6", "+14|-7", "x2|/2", "+10|-5", "x2|-5", "+16|-8", "+12|-6", "+18|-9", "+14|-8"], enemies: [[2, 12, "melee"], [5, 14, "armored"]], obstacles: [[4, "hammer"]] }),
  lv({ name: "Rapid Read", boss: 130, bossType: "ice", mods: { speed: 1.02, time: 80 }, gates: ["+14|-7", "+10|-5", "x2|-5", "+16|-8", "x2|/2", "+12|-6", "+20|-10", "+14|-7", "+16|-8"], enemies: [[1, 10, "ranged"], [6, 16, "melee"]], obstacles: [[3, "spinner"], [7, "hammer"]] }),
  lv({ name: "Blade Row", boss: 134, bossType: "fire", mods: { speed: 1.03, time: 80 }, gates: ["+12|-6", "+16|-8", "x2|/2", "+18|-9", "+12|-6", "x2|-6", "+14|-7", "+20|-10", "+18|-9"], enemies: [[3, 15, "armored"], [7, 12, "ranged"]], obstacles: [[2, "hammer"]] }),
  lv({ name: "Twin Traps", boss: 138, bossType: "shadow", mods: { speed: 1.03, time: 80 }, gates: ["+16|-8", "+12|-6", "x2|-6", "+14|-7", "x2|/2", "+18|-9", "+16|-8", "+20|-10", "+14|-7"], enemies: [[2, 14, "melee"], [5, 16, "armored"]], obstacles: [[4, "spinner"], [8, "hammer"]] }),
  lv({ name: "Heavy Squad", boss: 142, bossType: "ice", mods: { speed: 1.03, time: 80 }, gates: ["+14|-7", "+18|-9", "x2|/2", "+16|-8", "x2|-6", "+12|-6", "+22|-11", "+18|-9", "+16|-8"], enemies: [[1, 16, "armored"], [4, 12, "ranged"], [7, 15, "melee"]], obstacles: [[3, "hammer"]] }),
  lv({ name: "Split Decision", boss: 146, bossType: "fire", mods: { speed: 1.04, time: 78 }, gates: ["+16|-8", "+14|-7", "x2|-6", "+18|-9", "x2|/2", "+20|-10", "+14|-7", "+16|-8", "+22|-11"], enemies: [[2, 12, "ranged"], [6, 18, "melee"]], obstacles: [[5, "spinner"], [8, "hammer"]] }),
  lv({ name: "Iron Wall", boss: 150, bossType: "shadow", mods: { speed: 1.04, time: 78 }, gates: ["+18|-9", "+14|-7", "x2|/2", "+20|-10", "x2|-7", "+16|-8", "+18|-9", "+22|-11", "+16|-8"], enemies: [[3, 18, "armored"], [6, 14, "ranged"]], obstacles: [[2, "hammer"], [7, "spinner"]] }),
  lv({ name: "Quick Hands", boss: 153, bossType: "ice", mods: { speed: 1.04, time: 78 }, gates: ["+16|-8", "+20|-10", "x2|-7", "+18|-9", "x2|/2", "+14|-7", "+24|-12", "+18|-9", "+20|-10"], enemies: [[1, 14, "melee"], [4, 16, "armored"], [8, 12, "ranged"]], obstacles: [[5, "hammer"]] }),
  lv({ name: "Last Gate", boss: 157, bossType: "fire", mods: { speed: 1.05, time: 76 }, gates: ["+18|-9", "+16|-8", "x2|/2", "+22|-11", "x2|-7", "+20|-10", "+16|-8", "+18|-9", "+24|-12"], enemies: [[2, 16, "ranged"], [5, 18, "melee"], [7, 14, "armored"]], obstacles: [[3, "spinner"], [8, "hammer"]] }),
  lv({ name: "Twin Boss", boss: 162, bossType: "ice", mods: { speed: 1.05, time: 76 }, gates: ["+20|-10", "+18|-9", "x2|-7", "+16|-8", "x2|/2", "+22|-11", "+20|-10", "+24|-12", "+18|-9"], enemies: [[3, 18, "armored"], [6, 18, "melee"]], obstacles: [[2, "hammer"], [5, "spinner"]] }),

  /* Tier 3 (21-30): 9 gates, 3 enemies, tighter margins. */
  lv({ name: "Copper Run", boss: 161, bossType: "shadow", mods: { speed: 1.05, time: 78 }, gates: ["+16|-8", "+18|-9", "x2|/2", "+20|-10", "x2|-7", "+14|-7", "+22|-11", "+18|-9", "+20|-10"], enemies: [[2, 16, "melee"], [5, 18, "armored"], [8, 14, "ranged"]], obstacles: [[4, "hammer"]] }),
  lv({ name: "Needle Gap", boss: 162, bossType: "ice", mods: { speed: 1.05, time: 78 }, gates: ["+18|-9", "+20|-10", "x2|-7", "+16|-8", "x2|/2", "+22|-11", "+18|-9", "+14|-7", "+24|-12"], enemies: [[1, 14, "ranged"], [4, 18, "melee"], [7, 16, "armored"]], obstacles: [[3, "spinner"], [6, "hammer"]] }),
  lv({ name: "Pendulum", boss: 159, bossType: "fire", mods: { speed: 1.06, time: 76 }, gates: ["+20|-10", "+16|-8", "x2|/2", "+18|-9", "x2|-7", "+20|-10", "+24|-12", "+18|-9", "+16|-8"], enemies: [[2, 18, "armored"], [5, 16, "ranged"], [8, 18, "melee"]], obstacles: [[1, "hammer"]] }),
  lv({ name: "Tight Turn", boss: 173, bossType: "shadow", mods: { speed: 1.06, time: 76 }, gates: ["+18|-9", "+22|-11", "x2|-7", "+20|-10", "x2|/2", "+16|-8", "+14|-7", "+24|-12", "+20|-10"], enemies: [[3, 16, "melee"], [6, 20, "armored"]], obstacles: [[2, "spinner"], [5, "hammer"], [8, "spinner"]] }),
  lv({ name: "Gauntlet", boss: 159, bossType: "ice", mods: { speed: 1.06, time: 76 }, gates: ["+20|-10", "+18|-9", "x2|/2", "+22|-11", "x2|-8", "+16|-8", "+18|-9", "+20|-10", "+24|-12"], enemies: [[1, 18, "ranged"], [4, 16, "melee"], [7, 20, "armored"]], obstacles: [[3, "hammer"]] }),
  lv({ name: "Razor Edge", boss: 159, bossType: "fire", mods: { speed: 1.07, time: 74 }, gates: ["+22|-11", "+18|-9", "x2|-8", "+20|-10", "x2|/2", "+24|-12", "+18|-9", "+16|-8", "+22|-11"], enemies: [[2, 20, "armored"], [5, 18, "ranged"], [8, 16, "melee"]], obstacles: [[1, "spinner"], [6, "hammer"]] }),
  lv({ name: "Lock Step", boss: 158, bossType: "shadow", mods: { speed: 1.07, time: 74 }, gates: ["+20|-10", "+24|-12", "x2|/2", "+18|-9", "x2|-8", "+22|-11", "+16|-8", "+20|-10", "+18|-9"], enemies: [[3, 18, "melee"], [6, 22, "armored"], [8, 16, "ranged"]], obstacles: [[4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Press On", boss: 161, bossType: "ice", mods: { speed: 1.07, time: 74 }, gates: ["+22|-11", "+20|-10", "x2|-8", "+24|-12", "x2|/2", "+18|-9", "+20|-10", "+22|-11", "+16|-8"], enemies: [[1, 16, "ranged"], [5, 20, "melee"], [7, 18, "armored"]], obstacles: [[2, "hammer"], [8, "spinner"]] }),
  lv({ name: "Break Line", boss: 156, bossType: "fire", mods: { speed: 1.08, time: 72 }, gates: ["+24|-12", "+20|-10", "x2|/2", "+22|-11", "x2|-8", "+18|-9", "+20|-10", "+24|-12", "+18|-9"], enemies: [[2, 20, "armored"], [4, 18, "melee"], [6, 22, "ranged"]], obstacles: [[5, "hammer"]] }),
  lv({ name: "Iron Gate", boss: 157, bossType: "shadow", mods: { speed: 1.08, time: 72 }, gates: ["+22|-11", "+24|-12", "x2|-8", "+20|-10", "x2|/2", "+18|-9", "+22|-11", "+16|-8", "+24|-12"], enemies: [[3, 22, "armored"], [5, 18, "melee"], [8, 20, "ranged"]], obstacles: [[2, "hammer"], [6, "spinner"]] }),

  /* Tier 4 (31-40): 10 gates, 3 enemies, 2-3 traps. */
  lv({ name: "Long Road", boss: 162, bossType: "ice", mods: { speed: 1.07, time: 76 }, gates: ["+18|-9", "+20|-10", "x2|/2", "+16|-8", "x2|-8", "+22|-11", "+18|-9", "x2|/2", "+24|-12", "+20|-10"], enemies: [[3, 18, "melee"], [6, 20, "armored"], [9, 16, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"]] }),
  lv({ name: "Swing Low", boss: 163, bossType: "fire", mods: { speed: 1.07, time: 76 }, gates: ["+20|-10", "+18|-9", "x2|-8", "+22|-11", "x2|/2", "+16|-8", "+20|-10", "x2|-8", "+18|-9", "+24|-12"], enemies: [[1, 16, "ranged"], [5, 20, "melee"], [8, 18, "armored"]], obstacles: [[4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Hammerfall", boss: 159, bossType: "shadow", mods: { speed: 1.07, time: 74 }, gates: ["+18|-9", "+22|-11", "x2|/2", "+20|-10", "x2|-8", "+24|-12", "+16|-8", "x2|-8", "+20|-10", "+18|-9"], enemies: [[2, 20, "armored"], [6, 18, "ranged"], [9, 22, "melee"]], obstacles: [[3, "hammer"], [8, "spinner"]] }),
  lv({ name: "No Brake", boss: 163, bossType: "ice", mods: { speed: 1.08, time: 74 }, gates: ["+20|-10", "+24|-12", "x2|-8", "+18|-9", "x2|/2", "+22|-11", "+16|-8", "x2|-8", "+20|-10", "+18|-9"], enemies: [[3, 18, "melee"], [5, 22, "armored"], [8, 16, "ranged"]], obstacles: [[1, "spinner"], [6, "hammer"]] }),
  lv({ name: "Split Lane", boss: 160, bossType: "fire", mods: { speed: 1.08, time: 74 }, gates: ["+22|-11", "+20|-10", "x2|/2", "+24|-12", "x2|-8", "+18|-9", "+20|-10", "x2|-8", "+22|-11", "+16|-8"], enemies: [[2, 22, "armored"], [4, 18, "melee"], [7, 20, "ranged"]], obstacles: [[5, "hammer"], [9, "spinner"]] }),
  lv({ name: "Twin Wall", boss: 161, bossType: "shadow", mods: { speed: 1.08, time: 74 }, gates: ["+20|-10", "+18|-9", "x2|-8", "+22|-11", "x2|/2", "+16|-8", "+24|-12", "x2|-8", "+20|-10", "+22|-11"], enemies: [[1, 18, "ranged"], [5, 22, "melee"], [8, 20, "armored"]], obstacles: [[3, "spinner"], [6, "hammer"]] }),
  lv({ name: "Fast Hands", boss: 163, bossType: "ice", mods: { speed: 1.09, time: 72 }, gates: ["+24|-12", "+20|-10", "x2|/2", "+18|-9", "x2|-8", "+22|-11", "+16|-8", "x2|-8", "+20|-10", "+24|-12"], enemies: [[2, 20, "armored"], [4, 16, "ranged"], [7, 22, "melee"]], obstacles: [[5, "hammer"], [8, "spinner"]] }),
  lv({ name: "Cross Cut", boss: 162, bossType: "fire", mods: { speed: 1.09, time: 72 }, gates: ["+20|-10", "+22|-11", "x2|-8", "+24|-12", "x2|/2", "+18|-9", "+20|-10", "x2|-8", "+16|-8", "+22|-11"], enemies: [[3, 22, "melee"], [6, 20, "armored"], [9, 18, "ranged"]], obstacles: [[1, "hammer"], [4, "spinner"]] }),
  lv({ name: "Pincer", boss: 162, bossType: "shadow", mods: { speed: 1.09, time: 72 }, gates: ["+22|-11", "+24|-12", "x2|/2", "+20|-10", "x2|-8", "+18|-9", "+22|-11", "x2|-8", "+16|-8", "+20|-10"], enemies: [[2, 18, "ranged"], [5, 22, "armored"], [8, 20, "melee"]], obstacles: [[3, "hammer"], [7, "spinner"]] }),
  lv({ name: "Iron Curtain", boss: 161, bossType: "ice", mods: { speed: 1.09, time: 70 }, gates: ["+24|-12", "+20|-10", "x2|-8", "+22|-11", "x2|/2", "+18|-9", "+24|-12", "x2|-8", "+20|-10", "+22|-11"], enemies: [[3, 24, "armored"], [6, 20, "melee"], [9, 18, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"]] }),

  /* Tier 5 (41-50): 10 gates, enemies 20-26, margins ~80%. */
  lv({ name: "Red Zone", boss: 163, bossType: "fire", mods: { speed: 1.09, time: 72 }, gates: ["+20|-10", "+22|-11", "x2|/2", "+18|-9", "x2|-8", "+24|-12", "+20|-10", "x2|/2", "+16|-8", "+22|-11"], enemies: [[2, 20, "melee"], [5, 22, "armored"], [8, 18, "ranged"]], obstacles: [[3, "hammer"], [7, "spinner"]] }),
  lv({ name: "Sweep", boss: 163, bossType: "shadow", mods: { speed: 1.09, time: 72 }, gates: ["+22|-11", "+20|-10", "x2|-8", "+24|-12", "x2|/2", "+18|-9", "+22|-11", "x2|-8", "+20|-10", "+16|-8"], enemies: [[1, 18, "ranged"], [4, 22, "melee"], [7, 20, "armored"]], obstacles: [[5, "hammer"], [9, "spinner"]] }),
  lv({ name: "Double Spin", boss: 158, bossType: "ice", mods: { speed: 1.1, time: 70 }, gates: ["+20|-10", "+24|-12", "x2|/2", "+22|-11", "x2|-8", "+18|-9", "+20|-10", "x2|-8", "+24|-12", "+18|-9"], enemies: [[3, 22, "armored"], [6, 20, "ranged"], [9, 24, "melee"]], obstacles: [[2, "spinner"], [5, "hammer"]] }),
  lv({ name: "Hard Turn", boss: 162, bossType: "fire", mods: { speed: 1.1, time: 70 }, gates: ["+24|-12", "+20|-10", "x2|-8", "+18|-9", "x2|/2", "+22|-11", "+20|-10", "x2|-8", "+16|-8", "+24|-12"], enemies: [[2, 20, "melee"], [5, 24, "armored"], [8, 18, "ranged"]], obstacles: [[1, "hammer"], [4, "spinner"], [7, "hammer"]] }),
  lv({ name: "Pressure", boss: 159, bossType: "shadow", mods: { speed: 1.1, time: 70 }, gates: ["+22|-11", "+24|-12", "x2|/2", "+20|-10", "x2|-8", "+18|-9", "+22|-11", "x2|-8", "+20|-10", "+16|-8"], enemies: [[3, 24, "armored"], [5, 20, "melee"], [8, 22, "ranged"]], obstacles: [[2, "spinner"], [6, "hammer"]] }),
  lv({ name: "Backline", boss: 159, bossType: "ice", mods: { speed: 1.1, time: 70 }, gates: ["+20|-10", "+18|-9", "x2|-8", "+22|-11", "x2|/2", "+24|-12", "+20|-10", "x2|-8", "+18|-9", "+22|-11"], enemies: [[1, 20, "ranged"], [4, 24, "melee"], [7, 22, "armored"]], obstacles: [[3, "hammer"], [8, "spinner"]] }),
  lv({ name: "Overrun", boss: 161, bossType: "fire", mods: { speed: 1.1, time: 68 }, gates: ["+24|-12", "+22|-11", "x2|/2", "+20|-10", "x2|-8", "+18|-9", "+24|-12", "x2|-8", "+20|-10", "+22|-11"], enemies: [[2, 22, "armored"], [5, 18, "ranged"], [8, 24, "melee"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Hold Fast", boss: 160, bossType: "shadow", mods: { speed: 1.1, time: 68 }, gates: ["+22|-11", "+20|-10", "x2|-8", "+24|-12", "x2|/2", "+18|-9", "+22|-11", "x2|-8", "+20|-10", "+24|-12"], enemies: [[3, 24, "melee"], [6, 22, "armored"], [9, 20, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"]] }),
  lv({ name: "Crunch", boss: 160, bossType: "ice", mods: { speed: 1.1, time: 68 }, gates: ["+24|-12", "+20|-10", "x2|/2", "+22|-11", "x2|-8", "+18|-9", "+24|-12", "x2|-8", "+20|-10", "+18|-9"], enemies: [[1, 22, "ranged"], [4, 24, "armored"], [7, 20, "melee"]], obstacles: [[3, "hammer"], [6, "spinner"]] }),
  lv({ name: "Halfway Beast", boss: 159, bossType: "fire", mods: { speed: 1.1, time: 66 }, gates: ["+22|-11", "+24|-12", "x2|-8", "+20|-10", "x2|/2", "+18|-9", "+22|-11", "x2|-8", "+24|-12", "+20|-10"], enemies: [[3, 26, "armored"], [6, 22, "melee"], [9, 20, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"]] }),

  /* Tier 6 (51-60): 10 gates, 3 traps, razor margins. */
  lv({ name: "Black Ice", boss: 161, bossType: "ice", mods: { speed: 1.1, time: 70 }, gates: ["+22|-11", "+24|-12", "x2|/2", "+20|-10", "x2|-8", "+26|-13", "+22|-11", "x2|/2", "+18|-9", "+24|-12"], enemies: [[2, 22, "melee"], [5, 24, "armored"], [8, 20, "ranged"]], obstacles: [[3, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Rush Hour", boss: 161, bossType: "fire", mods: { speed: 1.1, time: 70 }, gates: ["+24|-12", "+22|-11", "x2|-8", "+26|-13", "x2|/2", "+20|-10", "+24|-12", "x2|-8", "+22|-11", "+18|-9"], enemies: [[1, 20, "ranged"], [4, 24, "melee"], [7, 22, "armored"]], obstacles: [[2, "spinner"], [5, "hammer"], [8, "spinner"]] }),
  lv({ name: "Wide Swing", boss: 158, bossType: "shadow", mods: { speed: 1.11, time: 68 }, gates: ["+22|-11", "+26|-13", "x2|/2", "+24|-12", "x2|-8", "+18|-9", "+22|-11", "x2|-8", "+26|-13", "+20|-10"], enemies: [[3, 24, "armored"], [6, 22, "ranged"], [9, 24, "melee"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "No Quarter", boss: 158, bossType: "ice", mods: { speed: 1.11, time: 68 }, gates: ["+26|-13", "+22|-11", "x2|-8", "+20|-10", "x2|/2", "+24|-12", "+22|-11", "x2|-8", "+18|-9", "+26|-13"], enemies: [[2, 24, "melee"], [5, 26, "armored"], [8, 20, "ranged"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Hammer Time", boss: 157, bossType: "fire", mods: { speed: 1.11, time: 68 }, gates: ["+24|-12", "+26|-13", "x2|/2", "+22|-11", "x2|-8", "+20|-10", "+24|-12", "x2|-8", "+22|-11", "+18|-9"], enemies: [[3, 26, "armored"], [5, 22, "melee"], [8, 24, "ranged"]], obstacles: [[2, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Squeeze", boss: 157, bossType: "shadow", mods: { speed: 1.11, time: 66 }, gates: ["+22|-11", "+20|-10", "x2|-8", "+24|-12", "x2|/2", "+26|-13", "+22|-11", "x2|-8", "+20|-10", "+24|-12"], enemies: [[1, 22, "ranged"], [4, 26, "melee"], [7, 24, "armored"]], obstacles: [[3, "hammer"], [8, "spinner"]] }),
  lv({ name: "Blade Dance", boss: 157, bossType: "ice", mods: { speed: 1.12, time: 66 }, gates: ["+26|-13", "+24|-12", "x2|/2", "+22|-11", "x2|-8", "+20|-10", "+26|-13", "x2|-8", "+22|-11", "+24|-12"], enemies: [[2, 24, "armored"], [5, 22, "ranged"], [8, 26, "melee"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Storm Gate", boss: 157, bossType: "fire", mods: { speed: 1.12, time: 66 }, gates: ["+24|-12", "+22|-11", "x2|-8", "+26|-13", "x2|/2", "+20|-10", "+24|-12", "x2|-8", "+22|-11", "+26|-13"], enemies: [[3, 26, "melee"], [6, 24, "armored"], [9, 22, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "Final Push", boss: 158, bossType: "shadow", mods: { speed: 1.12, time: 66 }, gates: ["+26|-13", "+22|-11", "x2|/2", "+24|-12", "x2|-8", "+20|-10", "+26|-13", "x2|-8", "+22|-11", "+20|-10"], enemies: [[1, 24, "ranged"], [4, 26, "armored"], [7, 22, "melee"]], obstacles: [[3, "hammer"], [6, "spinner"]] }),
  lv({ name: "Titan Gate", boss: 156, bossType: "ice", mods: { speed: 1.12, time: 64 }, gates: ["+24|-12", "+26|-13", "x2|-8", "+22|-11", "x2|/2", "+20|-10", "+24|-12", "x2|-8", "+26|-13", "+22|-11"], enemies: [[3, 28, "armored"], [6, 24, "melee"], [9, 22, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),

  /* Tier 7 (61-70): 11 gates. */
  lv({ name: "Deep Run", boss: 158, bossType: "fire", mods: { speed: 1.12, time: 66 }, gates: ["+24|-12", "+22|-11", "x2|/2", "+26|-13", "x2|-8", "+20|-10", "+24|-12", "x2|/2", "+22|-11", "+18|-9", "+26|-13"], enemies: [[2, 24, "melee"], [5, 26, "armored"], [8, 22, "ranged"]], obstacles: [[3, "hammer"], [7, "spinner"]] }),
  lv({ name: "Razor Run", boss: 158, bossType: "shadow", mods: { speed: 1.12, time: 66 }, gates: ["+26|-13", "+24|-12", "x2|-8", "+22|-11", "x2|/2", "+20|-10", "+26|-13", "x2|-8", "+24|-12", "+22|-11", "+18|-9"], enemies: [[1, 22, "ranged"], [4, 26, "melee"], [7, 24, "armored"]], obstacles: [[2, "spinner"], [5, "hammer"], [8, "spinner"]] }),
  lv({ name: "Gauntlet II", boss: 155, bossType: "ice", mods: { speed: 1.13, time: 64 }, gates: ["+24|-12", "+26|-13", "x2|/2", "+22|-11", "x2|-8", "+20|-10", "+24|-12", "x2|-8", "+26|-13", "+22|-11", "+18|-9"], enemies: [[3, 26, "armored"], [6, 24, "ranged"], [9, 26, "melee"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "Cold Steel", boss: 157, bossType: "fire", mods: { speed: 1.13, time: 64 }, gates: ["+26|-13", "+22|-11", "x2|-8", "+24|-12", "x2|/2", "+20|-10", "+26|-13", "x2|-8", "+22|-11", "+18|-9", "+24|-12"], enemies: [[2, 24, "melee"], [5, 28, "armored"], [8, 22, "ranged"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Red Line", boss: 155, bossType: "shadow", mods: { speed: 1.13, time: 64 }, gates: ["+24|-12", "+26|-13", "x2|/2", "+22|-11", "x2|-8", "+20|-10", "+24|-12", "x2|-8", "+26|-13", "+22|-11", "+20|-10"], enemies: [[3, 26, "armored"], [5, 24, "melee"], [8, 26, "ranged"]], obstacles: [[2, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Slipstream", boss: 153, bossType: "ice", mods: { speed: 1.13, time: 64 }, gates: ["+26|-13", "+24|-12", "x2|-8", "+22|-11", "x2|/2", "+20|-10", "+26|-13", "x2|-8", "+24|-12", "+22|-11", "+18|-9"], enemies: [[1, 24, "ranged"], [4, 28, "melee"], [7, 26, "armored"]], obstacles: [[3, "hammer"], [8, "spinner"]] }),
  lv({ name: "Hard Stop", boss: 154, bossType: "fire", mods: { speed: 1.14, time: 62 }, gates: ["+24|-12", "+22|-11", "x2|/2", "+26|-13", "x2|-8", "+20|-10", "+24|-12", "x2|-8", "+22|-11", "+20|-10", "+26|-13"], enemies: [[2, 26, "armored"], [5, 24, "ranged"], [8, 28, "melee"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Pulse", boss: 154, bossType: "shadow", mods: { speed: 1.14, time: 62 }, gates: ["+26|-13", "+24|-12", "x2|-8", "+22|-11", "x2|/2", "+20|-10", "+26|-13", "x2|-8", "+24|-12", "+22|-11", "+20|-10"], enemies: [[3, 28, "melee"], [6, 26, "armored"], [9, 24, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "Edge Walk", boss: 154, bossType: "ice", mods: { speed: 1.14, time: 62 }, gates: ["+24|-12", "+26|-13", "x2|/2", "+22|-11", "x2|-8", "+20|-10", "+24|-12", "x2|-8", "+26|-13", "+22|-11", "+18|-9"], enemies: [[1, 26, "ranged"], [4, 28, "armored"], [7, 24, "melee"]], obstacles: [[3, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Gate Crush", boss: 152, bossType: "fire", mods: { speed: 1.14, time: 60 }, gates: ["+26|-13", "+22|-11", "x2|-8", "+24|-12", "x2|/2", "+20|-10", "+26|-13", "x2|-8", "+22|-11", "+20|-10", "+24|-12"], enemies: [[3, 30, "armored"], [6, 26, "melee"], [9, 24, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "spinner"]] }),

  /* Tier 8 (71-80): 11 gates, enemies 26-30. */
  lv({ name: "White Knuckle", boss: 154, bossType: "shadow", mods: { speed: 1.14, time: 62 }, gates: ["+26|-13", "+24|-12", "x2|/2", "+28|-14", "x2|-9", "+22|-11", "+26|-13", "x2|/2", "+24|-12", "+20|-10", "+28|-14"], enemies: [[2, 26, "melee"], [5, 28, "armored"], [8, 24, "ranged"]], obstacles: [[3, "hammer"], [7, "spinner"]] }),
  lv({ name: "Storm Edge", boss: 155, bossType: "ice", mods: { speed: 1.14, time: 62 }, gates: ["+28|-14", "+26|-13", "x2|-9", "+24|-12", "x2|/2", "+22|-11", "+28|-14", "x2|-9", "+26|-13", "+24|-12", "+20|-10"], enemies: [[1, 24, "ranged"], [4, 28, "melee"], [7, 26, "armored"]], obstacles: [[2, "spinner"], [5, "hammer"], [8, "spinner"]] }),
  lv({ name: "Sawmill", boss: 151, bossType: "fire", mods: { speed: 1.15, time: 60 }, gates: ["+26|-13", "+28|-14", "x2|/2", "+24|-12", "x2|-9", "+22|-11", "+26|-13", "x2|-9", "+28|-14", "+24|-12", "+20|-10"], enemies: [[3, 28, "armored"], [6, 26, "ranged"], [9, 28, "melee"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "Breaker", boss: 153, bossType: "shadow", mods: { speed: 1.15, time: 60 }, gates: ["+28|-14", "+24|-12", "x2|-9", "+26|-13", "x2|/2", "+22|-11", "+28|-14", "x2|-9", "+24|-12", "+20|-10", "+26|-13"], enemies: [[2, 26, "melee"], [5, 30, "armored"], [8, 24, "ranged"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Twin Saw", boss: 150, bossType: "ice", mods: { speed: 1.15, time: 60 }, gates: ["+26|-13", "+28|-14", "x2|/2", "+24|-12", "x2|-9", "+22|-11", "+26|-13", "x2|-9", "+28|-14", "+24|-12", "+22|-11"], enemies: [[3, 30, "armored"], [6, 26, "melee"], [9, 28, "ranged"]], obstacles: [[2, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Overdrive", boss: 150, bossType: "fire", mods: { speed: 1.15, time: 58 }, gates: ["+28|-14", "+26|-13", "x2|-9", "+24|-12", "x2|/2", "+22|-11", "+28|-14", "x2|-9", "+26|-13", "+24|-12", "+20|-10"], enemies: [[1, 26, "ranged"], [4, 30, "melee"], [7, 28, "armored"]], obstacles: [[3, "hammer"], [8, "spinner"]] }),
  lv({ name: "Kill Zone", boss: 150, bossType: "shadow", mods: { speed: 1.15, time: 58 }, gates: ["+26|-13", "+24|-12", "x2|/2", "+28|-14", "x2|-9", "+22|-11", "+26|-13", "x2|-9", "+24|-12", "+22|-11", "+28|-14"], enemies: [[2, 28, "armored"], [5, 26, "ranged"], [8, 30, "melee"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Last Light", boss: 150, bossType: "ice", mods: { speed: 1.16, time: 58 }, gates: ["+28|-14", "+26|-13", "x2|-9", "+24|-12", "x2|/2", "+22|-11", "+28|-14", "x2|-9", "+26|-13", "+24|-12", "+22|-11"], enemies: [[3, 30, "melee"], [6, 28, "armored"], [9, 26, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "Pressure II", boss: 150, bossType: "fire", mods: { speed: 1.16, time: 56 }, gates: ["+26|-13", "+28|-14", "x2|/2", "+24|-12", "x2|-9", "+22|-11", "+26|-13", "x2|-9", "+28|-14", "+24|-12", "+20|-10"], enemies: [[1, 28, "ranged"], [4, 30, "armored"], [7, 26, "melee"]], obstacles: [[3, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Wall of Blades", boss: 149, bossType: "shadow", mods: { speed: 1.16, time: 56 }, gates: ["+28|-14", "+24|-12", "x2|-9", "+26|-13", "x2|/2", "+22|-11", "+28|-14", "x2|-9", "+24|-12", "+22|-11", "+26|-13"], enemies: [[3, 32, "armored"], [6, 28, "melee"], [9, 26, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "spinner"]] }),

  /* Tier 9 (81-90): 11 gates, near the cap. */
  lv({ name: "Abyss Gate", boss: 151, bossType: "ice", mods: { speed: 1.16, time: 58 }, gates: ["+28|-14", "+26|-13", "x2|/2", "+30|-15", "x2|-9", "+24|-12", "+28|-14", "x2|/2", "+26|-13", "+22|-11", "+30|-15"], enemies: [[2, 28, "melee"], [5, 30, "armored"], [8, 26, "ranged"]], obstacles: [[3, "hammer"], [7, "spinner"]] }),
  lv({ name: "Shatter", boss: 151, bossType: "fire", mods: { speed: 1.16, time: 58 }, gates: ["+30|-15", "+28|-14", "x2|-9", "+26|-13", "x2|/2", "+24|-12", "+30|-15", "x2|-9", "+28|-14", "+26|-13", "+22|-11"], enemies: [[1, 26, "ranged"], [4, 30, "melee"], [7, 28, "armored"]], obstacles: [[2, "spinner"], [5, "hammer"], [8, "spinner"]] }),
  lv({ name: "Red Dust", boss: 147, bossType: "shadow", mods: { speed: 1.17, time: 56 }, gates: ["+28|-14", "+30|-15", "x2|/2", "+26|-13", "x2|-9", "+24|-12", "+28|-14", "x2|-9", "+30|-15", "+26|-13", "+22|-11"], enemies: [[3, 30, "armored"], [6, 28, "ranged"], [9, 30, "melee"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "Iron Rain", boss: 149, bossType: "ice", mods: { speed: 1.17, time: 56 }, gates: ["+30|-15", "+26|-13", "x2|-9", "+28|-14", "x2|/2", "+24|-12", "+30|-15", "x2|-9", "+26|-13", "+22|-11", "+28|-14"], enemies: [[2, 28, "melee"], [5, 32, "armored"], [8, 26, "ranged"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Last Stand", boss: 145, bossType: "fire", mods: { speed: 1.17, time: 56 }, gates: ["+28|-14", "+30|-15", "x2|/2", "+26|-13", "x2|-9", "+24|-12", "+28|-14", "x2|-9", "+30|-15", "+26|-13", "+24|-12"], enemies: [[3, 32, "armored"], [6, 28, "melee"], [9, 30, "ranged"]], obstacles: [[2, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Blackout", boss: 146, bossType: "shadow", mods: { speed: 1.17, time: 54 }, gates: ["+30|-15", "+28|-14", "x2|-9", "+26|-13", "x2|/2", "+24|-12", "+30|-15", "x2|-9", "+28|-14", "+26|-13", "+22|-11"], enemies: [[1, 28, "ranged"], [4, 32, "melee"], [7, 30, "armored"]], obstacles: [[3, "hammer"], [8, "spinner"]] }),
  lv({ name: "Redline II", boss: 146, bossType: "ice", mods: { speed: 1.18, time: 54 }, gates: ["+28|-14", "+26|-13", "x2|/2", "+30|-15", "x2|-9", "+24|-12", "+28|-14", "x2|-9", "+26|-13", "+24|-12", "+30|-15"], enemies: [[2, 30, "armored"], [5, 28, "ranged"], [8, 32, "melee"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "The Grinder", boss: 146, bossType: "fire", mods: { speed: 1.18, time: 54 }, gates: ["+30|-15", "+28|-14", "x2|-9", "+26|-13", "x2|/2", "+24|-12", "+30|-15", "x2|-9", "+28|-14", "+26|-13", "+24|-12"], enemies: [[3, 32, "melee"], [6, 30, "armored"], [9, 28, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "Final Wall", boss: 146, bossType: "shadow", mods: { speed: 1.18, time: 52 }, gates: ["+28|-14", "+30|-15", "x2|/2", "+26|-13", "x2|-9", "+24|-12", "+28|-14", "x2|-9", "+30|-15", "+26|-13", "+22|-11"], enemies: [[1, 30, "ranged"], [4, 32, "armored"], [7, 28, "melee"]], obstacles: [[3, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Ninety-Nine", boss: 144, bossType: "ice", mods: { speed: 1.18, time: 52 }, gates: ["+30|-15", "+26|-13", "x2|-9", "+28|-14", "x2|/2", "+24|-12", "+30|-15", "x2|-9", "+26|-13", "+24|-12", "+28|-14"], enemies: [[3, 34, "armored"], [6, 30, "melee"], [9, 28, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "spinner"]] }),

  /* Tier 10 (91-100): 12 gates, the finale. */
  lv({ name: "Apex", boss: 146, bossType: "fire", mods: { speed: 1.18, time: 54 }, gates: ["+30|-15", "+28|-14", "x2|/2", "+32|-16", "x2|-10", "+26|-13", "+30|-15", "x2|/2", "+28|-14", "+24|-12", "+32|-16", "+26|-13"], enemies: [[2, 30, "melee"], [5, 32, "armored"], [8, 28, "ranged"]], obstacles: [[3, "hammer"], [7, "spinner"]] }),
  lv({ name: "Crown Fall", boss: 146, bossType: "shadow", mods: { speed: 1.18, time: 54 }, gates: ["+32|-16", "+30|-15", "x2|-10", "+28|-14", "x2|/2", "+26|-13", "+32|-16", "x2|-10", "+30|-15", "+28|-14", "+24|-12", "+26|-13"], enemies: [[1, 28, "ranged"], [4, 32, "melee"], [7, 30, "armored"]], obstacles: [[2, "spinner"], [5, "hammer"], [8, "spinner"]] }),
  lv({ name: "Red Horizon", boss: 142, bossType: "ice", mods: { speed: 1.19, time: 52 }, gates: ["+30|-15", "+32|-16", "x2|/2", "+28|-14", "x2|-10", "+26|-13", "+30|-15", "x2|-10", "+32|-16", "+28|-14", "+24|-12", "+26|-13"], enemies: [[3, 32, "armored"], [6, 30, "ranged"], [9, 32, "melee"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "No Retreat", boss: 144, bossType: "fire", mods: { speed: 1.19, time: 52 }, gates: ["+32|-16", "+28|-14", "x2|-10", "+30|-15", "x2|/2", "+26|-13", "+32|-16", "x2|-10", "+28|-14", "+24|-12", "+30|-15", "+26|-13"], enemies: [[2, 30, "melee"], [5, 34, "armored"], [8, 28, "ranged"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Death Row", boss: 141, bossType: "shadow", mods: { speed: 1.19, time: 50 }, gates: ["+30|-15", "+32|-16", "x2|/2", "+28|-14", "x2|-10", "+26|-13", "+30|-15", "x2|-10", "+32|-16", "+28|-14", "+26|-13", "+24|-12"], enemies: [[3, 34, "armored"], [6, 30, "melee"], [9, 32, "ranged"]], obstacles: [[2, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Storm King", boss: 141, bossType: "ice", mods: { speed: 1.2, time: 50 }, gates: ["+32|-16", "+30|-15", "x2|-10", "+28|-14", "x2|/2", "+26|-13", "+32|-16", "x2|-10", "+30|-15", "+28|-14", "+24|-12", "+26|-13"], enemies: [[1, 30, "ranged"], [4, 34, "melee"], [7, 32, "armored"]], obstacles: [[3, "hammer"], [8, "spinner"]] }),
  lv({ name: "Overlord", boss: 141, bossType: "fire", mods: { speed: 1.2, time: 50 }, gates: ["+30|-15", "+28|-14", "x2|/2", "+32|-16", "x2|-10", "+26|-13", "+30|-15", "x2|-10", "+28|-14", "+26|-13", "+32|-16", "+24|-12"], enemies: [[2, 32, "armored"], [5, 30, "ranged"], [8, 34, "melee"]], obstacles: [[1, "spinner"], [4, "hammer"], [7, "spinner"]] }),
  lv({ name: "Nightmare", boss: 141, bossType: "shadow", mods: { speed: 1.2, time: 48 }, gates: ["+32|-16", "+30|-15", "x2|-10", "+28|-14", "x2|/2", "+26|-13", "+32|-16", "x2|-10", "+30|-15", "+28|-14", "+26|-13", "+24|-12"], enemies: [[3, 34, "melee"], [6, 32, "armored"], [9, 30, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
  lv({ name: "Last Gate", boss: 141, bossType: "ice", mods: { speed: 1.22, time: 48 }, gates: ["+30|-15", "+32|-16", "x2|/2", "+28|-14", "x2|-10", "+26|-13", "+30|-15", "x2|-10", "+32|-16", "+28|-14", "+24|-12", "+26|-13"], enemies: [[1, 32, "ranged"], [4, 34, "armored"], [7, 30, "melee"]], obstacles: [[3, "hammer"], [6, "spinner"], [9, "hammer"]] }),
  lv({ name: "Count Master", boss: 139, bossType: "fire", mods: { speed: 1.25, time: 46 }, gates: ["+32|-16", "+28|-14", "x2|-10", "+30|-15", "x2|/2", "+26|-13", "+32|-16", "x2|-10", "+28|-14", "+24|-12", "+30|-15", "+26|-13"], enemies: [[3, 36, "armored"], [6, 32, "melee"], [9, 30, "ranged"]], obstacles: [[2, "hammer"], [5, "spinner"], [8, "hammer"]] }),
];

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const countMasterCampaign: LevelCampaign<CountMasterLevel> = {
  gameId: "count-master",
  levels: staticLevels("count-master", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `count-master-${index}`,
      index,
      difficulty: 10,
      data: endlessLevel(index),
    };
  },
};

export function levelConfig(index: number): CountMasterLevel {
  return getLevel(countMasterCampaign, index).data;
}

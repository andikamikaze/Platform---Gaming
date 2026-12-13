/*
 * Sword Master campaign: 100 handcrafted encounters ported verbatim from
 * Gaming/sword-master.js, then the legacy deterministic endless generator.
 *
 * Level data is plain serialisable data (no Phaser objects, no functions) so
 * the campaign can be validated headlessly.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { mulberry32, type RandomFn } from "./rng";

export const CAMPAIGN_LEVELS = 100;
/** Number of handcrafted legacy event nodes (EVENTS lives in logic.ts). */
export const EVENT_COUNT = 5;

export type LevelType = "fight" | "elite" | "boss" | "rest" | "shop" | "event";
export type EnemyAction = "atk" | "block" | "buff";
export type EnemyPattern = [EnemyAction, number];

export interface SwordEnemyDef {
  name: string;
  hp: number;
  dmg: number;
  pat: EnemyPattern[];
}

export interface SwordLevelData {
  id: number;
  act: number;
  type: LevelType;
  enemies?: SwordEnemyDef[];
  gold?: number;
  relic?: boolean;
  healPct?: number;
  shopTier?: number;
  eventIdx?: number;
}

/* Ported verbatim from Gaming/sword-master.js (LEVELS table). */
export const LEGACY_LEVELS: SwordLevelData[] = [
  {"id":1,"act":1,"type":"fight","enemies":[{"name":"Rat","hp":28,"dmg":7,"pat":[["atk",1],["atk",1],["block",6]]}],"gold":12},
  {"id":2,"act":1,"type":"fight","enemies":[{"name":"Bat Swarm","hp":24,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":12},
  {"id":3,"act":1,"type":"fight","enemies":[{"name":"Rat","hp":28,"dmg":7,"pat":[["atk",1],["atk",1],["block",6]]},{"name":"Bat Swarm","hp":19,"dmg":5,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":14},
  {"id":4,"act":1,"type":"rest","healPct":0.3},
  {"id":5,"act":1,"type":"fight","enemies":[{"name":"Cultist","hp":32,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":15},
  {"id":6,"act":1,"type":"shop","shopTier":1},
  {"id":7,"act":1,"type":"fight","enemies":[{"name":"Slime","hp":36,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":15},
  {"id":8,"act":1,"type":"event","eventIdx":0},
  {"id":9,"act":1,"type":"fight","enemies":[{"name":"Thief","hp":30,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]},{"name":"Rat","hp":25,"dmg":6,"pat":[["atk",1],["atk",1],["block",6]]}],"gold":16},
  {"id":10,"act":1,"type":"fight","enemies":[{"name":"Skeleton","hp":40,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":16},
  {"id":11,"act":1,"type":"rest","healPct":0.3},
  {"id":12,"act":1,"type":"fight","enemies":[{"name":"Cultist","hp":32,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]},{"name":"Bat Swarm","hp":24,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":17},
  {"id":13,"act":1,"type":"elite","enemies":[{"name":"Brute","hp":68,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]}],"gold":30,"relic":true},
  {"id":14,"act":1,"type":"shop","shopTier":1},
  {"id":15,"act":1,"type":"fight","enemies":[{"name":"Hex Mage","hp":34,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":17},
  {"id":16,"act":1,"type":"event","eventIdx":1},
  {"id":17,"act":1,"type":"fight","enemies":[{"name":"Slime","hp":36,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]},{"name":"Thief","hp":30,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":18},
  {"id":18,"act":1,"type":"fight","enemies":[{"name":"Skeleton","hp":40,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Rat","hp":28,"dmg":7,"pat":[["atk",1],["atk",1],["block",6]]}],"gold":18},
  {"id":19,"act":1,"type":"rest","healPct":0.3},
  {"id":20,"act":1,"type":"fight","enemies":[{"name":"Cultist","hp":35,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]},{"name":"Cultist","hp":32,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":19},
  {"id":21,"act":1,"type":"shop","shopTier":1},
  {"id":22,"act":1,"type":"fight","enemies":[{"name":"Hex Mage","hp":34,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Bat Swarm","hp":24,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":19},
  {"id":23,"act":1,"type":"elite","enemies":[{"name":"Sentinel","hp":76,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]}],"gold":32,"relic":true},
  {"id":24,"act":1,"type":"event","eventIdx":2},
  {"id":25,"act":1,"type":"fight","enemies":[{"name":"Thief","hp":33,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]},{"name":"Slime","hp":36,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":20},
  {"id":26,"act":1,"type":"fight","enemies":[{"name":"Skeleton","hp":44,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Cultist","hp":32,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":20},
  {"id":27,"act":1,"type":"rest","healPct":0.3},
  {"id":28,"act":1,"type":"shop","shopTier":1},
  {"id":29,"act":1,"type":"fight","enemies":[{"name":"Hex Mage","hp":37,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Thief","hp":30,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":21},
  {"id":30,"act":1,"type":"fight","enemies":[{"name":"Slime","hp":43,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]},{"name":"Skeleton","hp":40,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":22},
  {"id":31,"act":1,"type":"event","eventIdx":3},
  {"id":32,"act":1,"type":"fight","enemies":[{"name":"Brute","hp":58,"dmg":10,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Rat","hp":31,"dmg":7,"pat":[["atk",1],["atk",1],["block",6]]}],"gold":24},
  {"id":33,"act":1,"type":"boss","enemies":[{"name":"The Warden","hp":120,"dmg":12,"pat":[["atk",1],["block",10],["atk",2],["atk",1]]}],"gold":60,"relic":true},
  {"id":34,"act":2,"type":"fight","enemies":[{"name":"Skeleton","hp":48,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Bat Swarm","hp":29,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":20},
  {"id":35,"act":2,"type":"fight","enemies":[{"name":"Hex Mage","hp":41,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Cultist","hp":38,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":20},
  {"id":36,"act":2,"type":"shop","shopTier":2},
  {"id":37,"act":2,"type":"fight","enemies":[{"name":"Thief","hp":39,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]},{"name":"Slime","hp":43,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":21},
  {"id":38,"act":2,"type":"rest","healPct":0.28},
  {"id":39,"act":2,"type":"fight","enemies":[{"name":"Cultist","hp":42,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]},{"name":"Skeleton","hp":48,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":21},
  {"id":40,"act":2,"type":"event","eventIdx":4},
  {"id":41,"act":2,"type":"fight","enemies":[{"name":"Hex Mage","hp":44,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Thief","hp":36,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":22},
  {"id":42,"act":2,"type":"elite","enemies":[{"name":"Dark Knight","hp":79,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]}],"gold":35,"relic":true},
  {"id":43,"act":2,"type":"fight","enemies":[{"name":"Slime","hp":47,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]},{"name":"Slime","hp":43,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":22},
  {"id":44,"act":2,"type":"shop","shopTier":2},
  {"id":45,"act":2,"type":"fight","enemies":[{"name":"Skeleton","hp":52,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Hex Mage","hp":41,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":23},
  {"id":46,"act":2,"type":"rest","healPct":0.28},
  {"id":47,"act":2,"type":"fight","enemies":[{"name":"Assassin","hp":60,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]}],"gold":23},
  {"id":48,"act":2,"type":"event","eventIdx":0},
  {"id":49,"act":2,"type":"fight","enemies":[{"name":"Cultist","hp":45,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]},{"name":"Thief","hp":39,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]},{"name":"Bat Swarm","hp":29,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":24},
  {"id":50,"act":2,"type":"elite","enemies":[{"name":"Brute","hp":82,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Cultist","hp":38,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":38,"relic":true},
  {"id":51,"act":2,"type":"shop","shopTier":2},
  {"id":52,"act":2,"type":"fight","enemies":[{"name":"Dark Knight","hp":65,"dmg":11,"pat":[["atk",1],["block",10],["atk",2]]}],"gold":24},
  {"id":53,"act":2,"type":"fight","enemies":[{"name":"Hex Mage","hp":48,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Skeleton","hp":52,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":24},
  {"id":54,"act":2,"type":"rest","healPct":0.28},
  {"id":55,"act":2,"type":"event","eventIdx":1},
  {"id":56,"act":2,"type":"fight","enemies":[{"name":"Assassin","hp":66,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Thief","hp":39,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":25},
  {"id":57,"act":2,"type":"fight","enemies":[{"name":"Slime","hp":54,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]},{"name":"Hex Mage","hp":44,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":25},
  {"id":58,"act":2,"type":"elite","enemies":[{"name":"Sentinel","hp":91,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]}],"gold":40,"relic":true},
  {"id":59,"act":2,"type":"shop","shopTier":2},
  {"id":60,"act":2,"type":"fight","enemies":[{"name":"Skeleton","hp":60,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]},{"name":"Cultist","hp":45,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":26},
  {"id":61,"act":2,"type":"rest","healPct":0.28},
  {"id":62,"act":2,"type":"fight","enemies":[{"name":"Dark Knight","hp":72,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Bat Swarm","hp":34,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":26},
  {"id":63,"act":2,"type":"event","eventIdx":2},
  {"id":64,"act":2,"type":"fight","enemies":[{"name":"Assassin","hp":72,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Hex Mage","hp":44,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":27},
  {"id":65,"act":2,"type":"fight","enemies":[{"name":"Brute","hp":75,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Thief","hp":39,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":28},
  {"id":66,"act":2,"type":"boss","enemies":[{"name":"The Collector","hp":125,"dmg":12,"pat":[["atk",1],["buff",2],["atk",2],["block",10]]}],"gold":70,"relic":true},
  {"id":67,"act":3,"type":"fight","enemies":[{"name":"Dark Knight","hp":79,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Cultist","hp":48,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":24},
  {"id":68,"act":3,"type":"shop","shopTier":3},
  {"id":69,"act":3,"type":"fight","enemies":[{"name":"Assassin","hp":72,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Skeleton","hp":60,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":24},
  {"id":70,"act":3,"type":"rest","healPct":0.25},
  {"id":71,"act":3,"type":"fight","enemies":[{"name":"Hex Mage","hp":54,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Slime","hp":54,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":25},
  {"id":72,"act":3,"type":"event","eventIdx":3},
  {"id":73,"act":3,"type":"elite","enemies":[{"name":"Brute","hp":88,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Hex Mage","hp":44,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":42,"relic":true},
  {"id":74,"act":3,"type":"fight","enemies":[{"name":"Dark Knight","hp":86,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Thief","hp":45,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":25},
  {"id":75,"act":3,"type":"shop","shopTier":3},
  {"id":76,"act":3,"type":"fight","enemies":[{"name":"Assassin","hp":78,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Cultist","hp":48,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":26},
  {"id":77,"act":3,"type":"rest","healPct":0.25},
  {"id":78,"act":3,"type":"fight","enemies":[{"name":"Sentinel","hp":84,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]},{"name":"Bat Swarm","hp":36,"dmg":6,"pat":[["atk",1],["atk",1],["block",4]]}],"gold":26},
  {"id":79,"act":3,"type":"event","eventIdx":4},
  {"id":80,"act":3,"type":"elite","enemies":[{"name":"Dark Knight","hp":94,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Skeleton","hp":60,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":45,"relic":true},
  {"id":81,"act":3,"type":"fight","enemies":[{"name":"Hex Mage","hp":58,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]},{"name":"Assassin","hp":72,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]}],"gold":27},
  {"id":82,"act":3,"type":"shop","shopTier":3},
  {"id":83,"act":3,"type":"fight","enemies":[{"name":"Brute","hp":82,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Slime","hp":58,"dmg":9,"pat":[["atk",1],["block",8],["atk",2]]}],"gold":27},
  {"id":84,"act":3,"type":"rest","healPct":0.25},
  {"id":85,"act":3,"type":"fight","enemies":[{"name":"Assassin","hp":84,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Thief","hp":48,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":28},
  {"id":86,"act":3,"type":"event","eventIdx":0},
  {"id":87,"act":3,"type":"elite","enemies":[{"name":"Sentinel","hp":99,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]},{"name":"Cultist","hp":48,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":48,"relic":true},
  {"id":88,"act":3,"type":"fight","enemies":[{"name":"Dark Knight","hp":101,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Hex Mage","hp":51,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":28},
  {"id":89,"act":3,"type":"shop","shopTier":3},
  {"id":90,"act":3,"type":"fight","enemies":[{"name":"Brute","hp":95,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]},{"name":"Assassin","hp":78,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]}],"gold":29},
  {"id":91,"act":3,"type":"rest","healPct":0.25},
  {"id":92,"act":3,"type":"fight","enemies":[{"name":"Sentinel","hp":99,"dmg":11,"pat":[["block",12],["atk",2],["atk",1]]},{"name":"Thief","hp":48,"dmg":8,"pat":[["atk",1],["atk",1],["atk",1]]}],"gold":29},
  {"id":93,"act":3,"type":"event","eventIdx":1},
  {"id":94,"act":3,"type":"elite","enemies":[{"name":"The Warden","hp":108,"dmg":11,"pat":[["atk",1],["block",10],["atk",2],["atk",1]]},{"name":"Cultist","hp":51,"dmg":8,"pat":[["buff",2],["atk",1],["atk",1]]}],"gold":50,"relic":true},
  {"id":95,"act":3,"type":"fight","enemies":[{"name":"Dark Knight","hp":108,"dmg":12,"pat":[["atk",1],["block",10],["atk",2]]},{"name":"Hex Mage","hp":54,"dmg":9,"pat":[["buff",1],["atk",1],["atk",2]]}],"gold":30},
  {"id":96,"act":3,"type":"shop","shopTier":3},
  {"id":97,"act":3,"type":"fight","enemies":[{"name":"Assassin","hp":90,"dmg":13,"pat":[["atk",1],["atk",2],["buff",1]]},{"name":"Skeleton","hp":68,"dmg":10,"pat":[["atk",1],["block",7],["atk",1]]}],"gold":30},
  {"id":98,"act":3,"type":"rest","healPct":0.25},
  {"id":99,"act":3,"type":"fight","enemies":[{"name":"The Collector","hp":106,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2],["block",10]]},{"name":"Brute","hp":82,"dmg":11,"pat":[["atk",1],["buff",2],["atk",2]]}],"gold":35},
  {"id":100,"act":3,"type":"boss","enemies":[{"name":"The Corrupt Heart","hp":140,"dmg":13,"pat":[["atk",2],["atk",1],["block",12],["buff",3]]}],"gold":80,"relic":true},
];

/* ------------------------------ endless 101+ ------------------------------ */

const ENDLESS_POOL: SwordEnemyDef[] = [
  { name: "Void Rat", hp: 32, dmg: 8, pat: [["atk", 1], ["atk", 1], ["block", 6]] },
  { name: "Ash Cultist", hp: 36, dmg: 9, pat: [["buff", 2], ["atk", 1], ["atk", 1]] },
  { name: "Mire Slime", hp: 40, dmg: 9, pat: [["atk", 1], ["block", 8], ["atk", 2]] },
  { name: "Shade Thief", hp: 34, dmg: 9, pat: [["atk", 1], ["atk", 2], ["atk", 1]] },
  { name: "Bone Mage", hp: 38, dmg: 10, pat: [["buff", 1], ["atk", 1], ["atk", 2]] },
  { name: "Crypt Knight", hp: 74, dmg: 12, pat: [["atk", 1], ["block", 10], ["atk", 2]] },
  { name: "Dread Brute", hp: 72, dmg: 12, pat: [["atk", 1], ["buff", 2], ["atk", 2]] },
  { name: "Iron Sentinel", hp: 80, dmg: 11, pat: [["block", 12], ["atk", 2], ["atk", 1]] },
];

const ENDLESS_BOSSES: SwordEnemyDef[] = [
  { name: "Endless Warden", hp: 130, dmg: 12, pat: [["atk", 1], ["block", 10], ["atk", 2], ["atk", 1]] },
  { name: "Endless Collector", hp: 135, dmg: 12, pat: [["atk", 1], ["buff", 2], ["atk", 2], ["block", 10]] },
  { name: "Endless Heart", hp: 150, dmg: 13, pat: [["atk", 2], ["atk", 1], ["block", 12], ["buff", 3]] },
];

function scaleEnemy(enemy: SwordEnemyDef, scale: number): SwordEnemyDef {
  return {
    name: enemy.name,
    hp: Math.round(enemy.hp * scale),
    dmg: Math.round(enemy.dmg + (scale - 1) * 4),
    pat: enemy.pat.map((pattern): EnemyPattern => [pattern[0], pattern[1]]),
  };
}

function at<T>(items: readonly T[], index: number): T {
  const item = items[index];
  if (item === undefined) throw new Error(`Endless generator index out of range: ${index}`);
  return item;
}

/** Port of the legacy generateEndlessLevel(n); deterministic in n. */
export function generateLevel(n: number): SwordLevelData {
  const seed = (n * 2654435761) >>> 0;
  const rnd: RandomFn = mulberry32(seed);
  const tier = Math.floor((n - CAMPAIGN_LEVELS - 1) / 10);
  const act = 3 + Math.floor(tier / 3);
  const scale = 1 + (n - CAMPAIGN_LEVELS) * 0.03;
  const roll = rnd();
  let type: LevelType = "fight";
  if (n % 25 === 0) type = "boss";
  else if (n % 10 === 0) type = "elite";
  else if (roll < 0.1) type = "rest";
  else if (roll < 0.18) type = "shop";
  else if (roll < 0.26) type = "event";
  else if (roll < 0.36) type = "elite";
  else type = "fight";

  if (type === "rest") return { id: n, act, type, healPct: Math.max(0.2, 0.25 - tier * 0.01) };
  if (type === "shop") return { id: n, act, type, shopTier: Math.min(4, 3 + Math.floor(tier / 4)) };
  if (type === "event") return { id: n, act, type, eventIdx: Math.floor(rnd() * EVENT_COUNT) };

  let enemies: SwordEnemyDef[];
  if (type === "boss") {
    enemies = [scaleEnemy(at(ENDLESS_BOSSES, Math.floor(rnd() * ENDLESS_BOSSES.length)), scale * 1.1)];
  } else if (type === "elite") {
    const elite = at(ENDLESS_POOL, 5 + Math.floor(rnd() * 3));
    enemies = [scaleEnemy(elite, scale)];
    if (rnd() < 0.3) enemies.push(scaleEnemy(at(ENDLESS_POOL, Math.floor(rnd() * 5)), scale * 0.7));
  } else {
    const count = 1 + (rnd() < Math.min(0.6, 0.25 + tier * 0.03) ? 1 : 0);
    enemies = [];
    for (let i = 0; i < count; i += 1) {
      enemies.push(scaleEnemy(at(ENDLESS_POOL, Math.floor(rnd() * 5)), scale * (i ? 0.85 : 1)));
    }
  }
  const gold = Math.round((type === "boss" ? 70 : type === "elite" ? 35 : 18) + rnd() * 10 + tier * 2);
  return { id: n, act, type, enemies, gold, relic: type === "boss" || type === "elite" };
}

/* -------------------------------- campaign -------------------------------- */

export const swordMasterCampaign: LevelCampaign<SwordLevelData> = {
  gameId: "sword-master",
  levels: staticLevels("sword-master", LEGACY_LEVELS, {
    difficulty: (index) => Math.min(10, 1 + Math.floor((index - 1) / 10)),
  }),
  generate(index: number): ReturnType<LevelCampaign<SwordLevelData>["generate"]> {
    if (index <= CAMPAIGN_LEVELS) return getLevel(swordMasterCampaign, index);
    return {
      id: `sword-master-${index}`,
      index,
      difficulty: Math.min(10, 1 + Math.floor((index - 1) / 10)),
      data: generateLevel(index),
    };
  },
};

/** Data for any level index; 1-100 are static, 101+ come from the generator. */
export function levelConfig(index: number): SwordLevelData {
  const safe = Math.max(1, Math.floor(index) || 1);
  if (safe <= CAMPAIGN_LEVELS) {
    const level = LEGACY_LEVELS[safe - 1];
    if (level) return level;
  }
  return generateLevel(safe);
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

/** Compact level label used by the HUD and dialogs. */
export function levelLabel(index: number): string {
  return isEndless(index) ? `L${index} Endless` : `L${index}/${CAMPAIGN_LEVELS}`;
}

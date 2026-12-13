/*
 * Campaign data for airplane-combat. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/airplane-combat.js (extracted verbatim); 101+ reuses the
 * legacy deterministic endless generator (seeded by level number, never
 * Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { CAMPAIGN_TOTAL, type LevelPlan, type MissionDef, expandCampaign, levelPlan } from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

/* Ported verbatim from Gaming/airplane-combat.js (LEVELS table). */
export const MISSIONS: readonly MissionDef[] = [
  /* 1-10 · Training Wing */
  { name: "First Sortie", theme: 0, pace: 1.15, speed: 88, hp: 100, dmg: 100, air: "dart*3", ground: "", boss: "" },
  { name: "Coastal Patrol", theme: 0, pace: 1.12, speed: 89, hp: 101, dmg: 101, air: "dart*2 wing*2", ground: "flak", boss: "" },
  { name: "Drone Contact", theme: 1, pace: 1.1, speed: 91, hp: 103, dmg: 101, air: "dart*2 drone wing", ground: "flak", boss: "" },
  { name: "Gunship Alley", theme: 1, pace: 1.08, speed: 92, hp: 104, dmg: 102, air: "wing*2 gunship dart*2", ground: "flak tank", boss: "" },
  { name: "Ace of Dawn", theme: 1, pace: 1.05, speed: 98, hp: 110, dmg: 105, air: "dart*3 wing", ground: "flak", boss: "ace" },
  { name: "Orbit Break", theme: 0, pace: 1.06, speed: 94, hp: 107, dmg: 104, air: "dart*2 orbiter wing*2", ground: "flak tank", boss: "" },
  { name: "Seeker Swarm", theme: 3, pace: 1.04, speed: 96, hp: 108, dmg: 104, air: "drone seeker wing*2 dart*2", ground: "sam", boss: "" },
  { name: "Minefield Run", theme: 3, pace: 1.02, speed: 97, hp: 110, dmg: 105, air: "miner orbiter dart*2 wing", ground: "sam mortar", boss: "" },
  { name: "Crosswind", theme: 4, pace: 1.0, speed: 98, hp: 111, dmg: 106, air: "gunship*2 drone*2 seeker wing*2", ground: "flak tank sam", boss: "" },
  { name: "Iron Dreadnought", theme: 2, pace: 0.98, speed: 102, hp: 117, dmg: 109, air: "wing*2 dart*2 drone", ground: "flak mortar", boss: "dread" },
  /* 11-20 · Storm Squadron */
  { name: "Harbor Strike", theme: 0, pace: 0.98, speed: 101, hp: 114, dmg: 107, air: "dart*3 wing*2 orbiter", ground: "warship flak", boss: "" },
  { name: "Lancer Lock", theme: 2, pace: 0.96, speed: 102, hp: 115, dmg: 108, air: "lancer wing*2 dart*2", ground: "sam tesla", boss: "" },
  { name: "Tesla Grid", theme: 3, pace: 0.95, speed: 103, hp: 117, dmg: 108, air: "drone*3 orbiter*2", ground: "tesla flak", boss: "" },
  { name: "Night Raid", theme: 3, pace: 0.94, speed: 105, hp: 118, dmg: 109, air: "seeker*2 miner gunship wing*2", ground: "mortar cram", boss: "" },
  { name: "Crimson Ace", theme: 1, pace: 0.92, speed: 111, hp: 124, dmg: 112, air: "dart*3 wing*2", ground: "flak tank", boss: "ace" },
  { name: "Mortar Valley", theme: 0, pace: 0.94, speed: 107, hp: 121, dmg: 111, air: "orbiter*2 lancer drone*2", ground: "mortar sam", boss: "" },
  { name: "Carrier Hunt", theme: 2, pace: 0.92, speed: 108, hp: 122, dmg: 111, air: "gunship*2 wing*3", ground: "warship cram", boss: "" },
  { name: "Bunker Line", theme: 4, pace: 0.9, speed: 110, hp: 124, dmg: 112, air: "miner*2 seeker*2 drone*2", ground: "core flak", boss: "" },
  { name: "Thunder Run", theme: 4, pace: 0.88, speed: 111, hp: 125, dmg: 113, air: "lancer orbiter*2 gunship*2 dart*3", ground: "sam tesla tank", boss: "" },
  { name: "Dread at Dusk", theme: 3, pace: 0.88, speed: 115, hp: 131, dmg: 116, air: "dart*2 wing*2 drone", ground: "flak mortar", boss: "dread" },
  /* 21-30 · Desert Front */
  { name: "Sandstorm", theme: 1, pace: 0.9, speed: 114, hp: 128, dmg: 114, air: "dart*4 wing*2", ground: "flak*2", boss: "" },
  { name: "Core Breach", theme: 1, pace: 0.88, speed: 115, hp: 129, dmg: 115, air: "gunship*2 orbiter", ground: "core tank", boss: "" },
  { name: "Scramble", theme: 2, pace: 0.87, speed: 116, hp: 131, dmg: 115, air: "seeker*3 wing*3", ground: "sam*2", boss: "" },
  { name: "Midnight Wing", theme: 3, pace: 0.86, speed: 117, hp: 132, dmg: 116, air: "drone*2 miner lancer", ground: "mortar tesla", boss: "" },
  { name: "Phantom Ace", theme: 2, pace: 0.85, speed: 123, hp: 138, dmg: 119, air: "wing*3 orbiter*2", ground: "tank", boss: "ace" },
  { name: "Canyon Pass", theme: 0, pace: 0.86, speed: 120, hp: 135, dmg: 118, air: "lancer*2 gunship*2 dart*3", ground: "warship sam", boss: "" },
  { name: "SAM Umbrella", theme: 4, pace: 0.84, speed: 121, hp: 136, dmg: 118, air: "orbiter*2 seeker*3", ground: "sam*2 cram", boss: "" },
  { name: "Convoy Ambush", theme: 1, pace: 0.83, speed: 123, hp: 138, dmg: 119, air: "miner*2 gunship*2 wing*3", ground: "tank mortar", boss: "" },
  { name: "Siege of Flak", theme: 2, pace: 0.82, speed: 124, hp: 139, dmg: 120, air: "drone*4 lancer orbiter*2", ground: "flak*2 tesla", boss: "" },
  { name: "Dread Fortress", theme: 3, pace: 0.82, speed: 128, hp: 145, dmg: 123, air: "dart*3 wing*3", ground: "core cram", boss: "dread" },
  /* 31-40 · Arctic Edge */
  { name: "Whiteout", theme: 3, pace: 0.84, speed: 127, hp: 142, dmg: 121, air: "lancer*2 wing*2", ground: "sam tesla", boss: "" },
  { name: "Frozen Gunships", theme: 3, pace: 0.83, speed: 128, hp: 143, dmg: 122, air: "gunship*3 orbiter", ground: "warship", boss: "" },
  { name: "Aurora Strike", theme: 0, pace: 0.82, speed: 129, hp: 145, dmg: 122, air: "dart*4 drone*2 seeker*2", ground: "flak*2 tank", boss: "" },
  { name: "Icebreaker", theme: 4, pace: 0.81, speed: 130, hp: 146, dmg: 123, air: "miner*2 lancer*2 orbiter*2", ground: "mortar cram", boss: "" },
  { name: "Polar Ace", theme: 2, pace: 0.8, speed: 136, hp: 152, dmg: 126, air: "wing*4 drone*2", ground: "sam", boss: "ace" },
  { name: "Blizzard Run", theme: 4, pace: 0.79, speed: 133, hp: 149, dmg: 125, air: "seeker*4 wing*2 gunship", ground: "tesla*2", boss: "" },
  { name: "Tesla Tundra", theme: 3, pace: 0.78, speed: 134, hp: 150, dmg: 125, air: "orbiter*3 lancer", ground: "warship sam", boss: "" },
  { name: "Carrier Grave", theme: 2, pace: 0.77, speed: 136, hp: 152, dmg: 126, air: "gunship*2 miner*2 drone*3", ground: "core flak", boss: "" },
  { name: "Last Light", theme: 1, pace: 0.76, speed: 137, hp: 153, dmg: 127, air: "dart*4 lancer*2 wing*3", ground: "tank mortar sam", boss: "" },
  { name: "Dread Glacier", theme: 3, pace: 0.76, speed: 141, hp: 159, dmg: 130, air: "wing*3 orbiter*2", ground: "flak*2", boss: "dread" },
  /* 41-50 · Jungle Fire */
  { name: "Green Hell", theme: 1, pace: 0.78, speed: 140, hp: 156, dmg: 128, air: "dart*4 drone*2", ground: "flak tank", boss: "" },
  { name: "River Patrol", theme: 0, pace: 0.77, speed: 141, hp: 157, dmg: 129, air: "wing*3 gunship*2", ground: "warship", boss: "" },
  { name: "Orbiter Nest", theme: 4, pace: 0.76, speed: 142, hp: 159, dmg: 129, air: "orbiter*3 seeker*2", ground: "sam*2", boss: "" },
  { name: "Lancer Crossfire", theme: 2, pace: 0.75, speed: 143, hp: 160, dmg: 130, air: "lancer*3 drone*3", ground: "tesla mortar", boss: "" },
  { name: "Ace of Embers", theme: 2, pace: 0.74, speed: 149, hp: 166, dmg: 133, air: "gunship*2 wing*2", ground: "flak tank", boss: "ace" },
  { name: "Minefield Delta", theme: 4, pace: 0.73, speed: 146, hp: 163, dmg: 132, air: "miner*3 drone*2 wing*2", ground: "cram sam", boss: "" },
  { name: "Gunship Column", theme: 1, pace: 0.72, speed: 147, hp: 164, dmg: 132, air: "gunship*3 orbiter*2", ground: "warship tank", boss: "" },
  { name: "Bunker Complex", theme: 0, pace: 0.71, speed: 149, hp: 166, dmg: 133, air: "seeker*4 lancer*2", ground: "core mortar", boss: "" },
  { name: "Monsoon", theme: 4, pace: 0.7, speed: 150, hp: 167, dmg: 134, air: "dart*5 wing*3 drone*2", ground: "flak*2 tesla", boss: "" },
  { name: "Dread Citadel", theme: 3, pace: 0.7, speed: 154, hp: 173, dmg: 137, air: "wing*3 orbiter*2 lancer", ground: "sam*2", boss: "dread" },
  /* 51-60 · Night Wings */
  { name: "Eclipse", theme: 3, pace: 0.72, speed: 153, hp: 170, dmg: 135, air: "dart*4 seeker*2", ground: "flak*2", boss: "" },
  { name: "Seeker Storm", theme: 3, pace: 0.71, speed: 154, hp: 171, dmg: 136, air: "seeker*4 drone*3", ground: "cram", boss: "" },
  { name: "Neon Skyline", theme: 3, pace: 0.7, speed: 155, hp: 173, dmg: 136, air: "orbiter*2 gunship*2 wing*3", ground: "tesla sam", boss: "" },
  { name: "Railgun Ridge", theme: 2, pace: 0.69, speed: 156, hp: 174, dmg: 137, air: "lancer*3 miner*2", ground: "warship mortar", boss: "" },
  { name: "Midnight Ace", theme: 3, pace: 0.68, speed: 162, hp: 180, dmg: 140, air: "wing*3 gunship*2", ground: "sam tesla", boss: "ace" },
  { name: "Blackout", theme: 4, pace: 0.67, speed: 159, hp: 177, dmg: 139, air: "drone*4 wing*3", ground: "flak*3", boss: "" },
  { name: "Drone Hive", theme: 3, pace: 0.66, speed: 160, hp: 178, dmg: 139, air: "miner*3 orbiter*2 gunship*2", ground: "core cram", boss: "" },
  { name: "Carrier Night", theme: 2, pace: 0.65, speed: 162, hp: 180, dmg: 140, air: "seeker*3 lancer*2 wing*3", ground: "warship*2", boss: "" },
  { name: "Starfall", theme: 3, pace: 0.64, speed: 163, hp: 181, dmg: 141, air: "dart*5 drone*3 lancer", ground: "sam*2 mortar", boss: "" },
  { name: "Shadow Dread", theme: 3, pace: 0.66, speed: 167, hp: 187, dmg: 144, air: "wing*4 orbiter*2", ground: "flak*2", boss: "dread" },
  /* 61-70 · Iron Sky */
  { name: "Steel Horizon", theme: 0, pace: 0.68, speed: 166, hp: 184, dmg: 142, air: "dart*5 gunship*2", ground: "flak*2 tank", boss: "" },
  { name: "Heavy Metal", theme: 0, pace: 0.67, speed: 167, hp: 185, dmg: 143, air: "gunship*3 wing*3", ground: "warship sam", boss: "" },
  { name: "Tesla Spires", theme: 3, pace: 0.66, speed: 168, hp: 187, dmg: 143, air: "orbiter*3 drone*2", ground: "tesla*2", boss: "" },
  { name: "Bomber Escort", theme: 2, pace: 0.65, speed: 169, hp: 188, dmg: 144, air: "miner*2 gunship*3", ground: "cram flak", boss: "" },
  { name: "Ace of Spades", theme: 1, pace: 0.64, speed: 175, hp: 194, dmg: 147, air: "wing*4 lancer*2", ground: "tank sam", boss: "ace" },
  { name: "Flak Wall", theme: 0, pace: 0.63, speed: 172, hp: 191, dmg: 146, air: "dart*6 wing*3", ground: "flak*3", boss: "" },
  { name: "Mortar Rain", theme: 4, pace: 0.62, speed: 173, hp: 192, dmg: 146, air: "orbiter*3 seeker*3", ground: "mortar*2", boss: "" },
  { name: "Warship Row", theme: 2, pace: 0.63, speed: 175, hp: 194, dmg: 147, air: "gunship*2 lancer*3", ground: "warship*2", boss: "" },
  { name: "Core Meltdown", theme: 3, pace: 0.62, speed: 176, hp: 195, dmg: 148, air: "drone*4 miner*3", ground: "core tesla", boss: "" },
  { name: "Dread Armada", theme: 2, pace: 0.64, speed: 180, hp: 201, dmg: 151, air: "wing*4 gunship*2", ground: "sam*2", boss: "dread" },
  /* 71-80 · Volcano */
  { name: "Ash Cloud", theme: 2, pace: 0.66, speed: 179, hp: 198, dmg: 149, air: "dart*5 drone*2", ground: "flak*2", boss: "" },
  { name: "Magma Run", theme: 2, pace: 0.65, speed: 180, hp: 199, dmg: 150, air: "seeker*4 gunship*2", ground: "tank mortar", boss: "" },
  { name: "Lancer Inferno", theme: 2, pace: 0.64, speed: 181, hp: 201, dmg: 150, air: "lancer*4 wing*3", ground: "sam*2 tesla", boss: "" },
  { name: "Orbiter Ring", theme: 4, pace: 0.63, speed: 182, hp: 202, dmg: 151, air: "orbiter*4 drone*2", ground: "cram warship", boss: "" },
  { name: "Phoenix Ace", theme: 1, pace: 0.62, speed: 188, hp: 208, dmg: 154, air: "gunship*3 wing*3", ground: "flak*2", boss: "ace" },
  { name: "Ember Storm", theme: 2, pace: 0.61, speed: 185, hp: 205, dmg: 153, air: "dart*6 seeker*3", ground: "mortar*2", boss: "" },
  { name: "Seeker Blitz", theme: 4, pace: 0.6, speed: 186, hp: 206, dmg: 153, air: "drone*5 wing*3", ground: "tesla*2", boss: "" },
  { name: "Bunker Inferno", theme: 2, pace: 0.61, speed: 188, hp: 208, dmg: 154, air: "miner*3 lancer*2 gunship*2", ground: "core cram", boss: "" },
  { name: "Final Approach", theme: 0, pace: 0.6, speed: 189, hp: 209, dmg: 155, air: "wing*4 orbiter*3 lancer*2", ground: "warship sam", boss: "" },
  { name: "Dread Caldera", theme: 2, pace: 0.62, speed: 193, hp: 215, dmg: 158, air: "gunship*3 drone*2", ground: "flak*2", boss: "dread" },
  /* 81-90 · Orbital Siege */
  { name: "Thin Air", theme: 3, pace: 0.64, speed: 192, hp: 212, dmg: 156, air: "dart*6 wing*3", ground: "flak*2 sam", boss: "" },
  { name: "Stratos", theme: 3, pace: 0.63, speed: 193, hp: 213, dmg: 157, air: "gunship*3 orbiter*3", ground: "warship", boss: "" },
  { name: "Ion Storm", theme: 4, pace: 0.62, speed: 194, hp: 215, dmg: 157, air: "lancer*3 drone*3 seeker*2", ground: "tesla*2 cram", boss: "" },
  { name: "Gunship Wall", theme: 0, pace: 0.61, speed: 195, hp: 216, dmg: 158, air: "gunship*4 wing*4", ground: "warship*2", boss: "" },
  { name: "Ghost Ace", theme: 3, pace: 0.6, speed: 201, hp: 222, dmg: 161, air: "wing*4 orbiter*2", ground: "sam*2", boss: "ace" },
  { name: "Meteor Shower", theme: 4, pace: 0.59, speed: 198, hp: 219, dmg: 160, air: "seeker*5 drone*3", ground: "mortar*2 flak", boss: "" },
  { name: "Tesla Array", theme: 3, pace: 0.58, speed: 199, hp: 220, dmg: 160, air: "lancer*3 orbiter*3 miner*2", ground: "tesla*2", boss: "" },
  { name: "Carrier Zero", theme: 0, pace: 0.59, speed: 201, hp: 222, dmg: 161, air: "gunship*3 wing*5", ground: "warship*2 core", boss: "" },
  { name: "Event Horizon", theme: 3, pace: 0.58, speed: 202, hp: 223, dmg: 162, air: "dart*7 drone*4 lancer*2", ground: "sam*3", boss: "" },
  { name: "Dread Star", theme: 3, pace: 0.6, speed: 206, hp: 229, dmg: 165, air: "wing*5 gunship*2", ground: "flak*2", boss: "dread" },
  /* 91-100 · Endgame */
  { name: "Last Squadron", theme: 0, pace: 0.62, speed: 205, hp: 226, dmg: 163, air: "dart*7 wing*4 gunship*2", ground: "flak*2 tank", boss: "" },
  { name: "Overdrive", theme: 4, pace: 0.61, speed: 206, hp: 227, dmg: 164, air: "drone*5 seeker*4", ground: "cram tesla", boss: "" },
  { name: "Bullet Hell", theme: 3, pace: 0.6, speed: 207, hp: 229, dmg: 164, air: "lancer*4 orbiter*3 gunship*3", ground: "sam*2 mortar", boss: "" },
  { name: "Ace Gauntlet", theme: 2, pace: 0.59, speed: 208, hp: 230, dmg: 165, air: "wing*5 drone*4 miner*2", ground: "warship*2", boss: "" },
  { name: "Red Baron", theme: 1, pace: 0.58, speed: 214, hp: 236, dmg: 168, air: "gunship*3 wing*4", ground: "flak*2 sam", boss: "ace" },
  { name: "Ground Zero", theme: 4, pace: 0.57, speed: 211, hp: 233, dmg: 167, air: "dart*8 seeker*4 lancer*2", ground: "tesla*2 cram", boss: "" },
  { name: "Storm of Steel", theme: 2, pace: 0.56, speed: 212, hp: 234, dmg: 167, air: "orbiter*4 gunship*4 drone*4", ground: "warship*2 mortar", boss: "" },
  { name: "No Retreat", theme: 3, pace: 0.57, speed: 214, hp: 236, dmg: 168, air: "wing*6 lancer*3 miner*3", ground: "core sam*2", boss: "" },
  { name: "The Brink", theme: 4, pace: 0.56, speed: 215, hp: 237, dmg: 169, air: "dart*8 drone*5 seeker*5 gunship*3", ground: "flak*3 tesla*2", boss: "" },
  { name: "Sky Fortress", theme: 2, pace: 0.58, speed: 219, hp: 240, dmg: 172, air: "wing*5 gunship*4 orbiter*3 lancer*3", ground: "warship*2 core*2", boss: "ace+dread" },
];

/** Level 1-100 read the static table; 101+ uses the seeded endless generator. */
export function planForLevel(level: number): LevelPlan {
  const n = Math.max(1, Math.round(level));
  const mission = MISSIONS[n - 1];
  if (n <= CAMPAIGN_TOTAL && mission) return expandCampaign(mission);
  return levelPlan(n, 0x5eed);
}

export const airplaneCombatCampaign: LevelCampaign<LevelPlan> = {
  gameId: "airplane-combat",
  levels: staticLevels("airplane-combat", MISSIONS.map((mission) => expandCampaign(mission)), {
    difficulty: (index) => Math.min(10, Math.ceil(index / 10)),
  }),
  generate(index) {
    return {
      id: `airplane-combat-${index}`,
      index,
      difficulty: 10,
      data: levelPlan(index, 0x5eed),
    };
  },
};

export function levelConfig(index: number): LevelPlan {
  return getLevel(airplaneCombatCampaign, index).data;
}

export function isEndless(index: number): boolean {
  return index > CAMPAIGN_LEVELS;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}

export function missionName(index: number): string {
  const n = Math.max(1, Math.round(index));
  return MISSIONS[n - 1]?.name ?? `Endless ${n - CAMPAIGN_TOTAL}`;
}

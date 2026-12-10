/*
 * Campaign data for stickman-hack-slash. Levels 1-100 are the handcrafted
 * LEVELS table from Gaming/stickman-hack-slash.js (extracted verbatim);
 * 101+ reuses the legacy deterministic endless generator.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type HackLevelDef, generateCampaignLevel } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/stickman-hack-slash.js (100 handcrafted levels). */
export const LEGACY_LEVELS: readonly HackLevelDef[] = [
  { id:1, name:"First Slash", seed:11021, target:1700, maxFoes:4, bruteChance:0.10, hpMul:0.80, hearts:3, gapMax:70, riseMax:70, botSpd:0.82 },
  { id:2, name:"Wooden Gate", seed:12031, target:1800, maxFoes:4, bruteChance:0.10, hpMul:0.82, hearts:3, gapMax:75, riseMax:72, botSpd:0.83 },
  { id:3, name:"Low Ridge", seed:13041, target:1850, maxFoes:5, bruteChance:0.12, hpMul:0.84, hearts:3, gapMax:78, riseMax:74, botSpd:0.84 },
  { id:4, name:"Bridge Run", seed:14051, target:1900, maxFoes:5, bruteChance:0.12, hpMul:0.86, hearts:3, gapMax:80, riseMax:76, botSpd:0.84 },
  { id:5, name:"Red Scout", seed:15061, target:1950, maxFoes:5, bruteChance:0.14, hpMul:0.88, hearts:3, gapMax:82, riseMax:78, botSpd:0.85 },
  { id:6, name:"Twin Steps", seed:16071, target:2000, maxFoes:6, bruteChance:0.14, hpMul:0.90, hearts:3, gapMax:84, riseMax:80, botSpd:0.85 },
  { id:7, name:"Gap Practice", seed:17081, target:2050, maxFoes:6, bruteChance:0.16, hpMul:0.92, hearts:3, gapMax:86, riseMax:82, botSpd:0.86 },
  { id:8, name:"Hill Guard", seed:18091, target:2100, maxFoes:6, bruteChance:0.16, hpMul:0.94, hearts:3, gapMax:88, riseMax:84, botSpd:0.86 },
  { id:9, name:"Pit Stop", seed:19101, target:2150, maxFoes:6, bruteChance:0.18, hpMul:0.96, hearts:3, gapMax:90, riseMax:86, botSpd:0.87 },
  { id:10, name:"Checkpoint Rush", seed:20111, target:2200, maxFoes:7, bruteChance:0.18, hpMul:0.98, hearts:3, gapMax:92, riseMax:88, botSpd:0.87 },
  { id:11, name:"Broken Road", seed:21121, target:2250, maxFoes:7, bruteChance:0.20, hpMul:1.00, hearts:3, gapMax:94, riseMax:90, botSpd:0.88 },
  { id:12, name:"Cliff Path", seed:22131, target:2300, maxFoes:7, bruteChance:0.20, hpMul:1.02, hearts:3, gapMax:96, riseMax:92, botSpd:0.88 },
  { id:13, name:"Brute Watch", seed:23141, target:2350, maxFoes:7, bruteChance:0.22, hpMul:1.04, hearts:3, gapMax:98, riseMax:94, botSpd:0.89 },
  { id:14, name:"Long Sprint", seed:24151, target:2400, maxFoes:8, bruteChance:0.22, hpMul:1.06, hearts:3, gapMax:100, riseMax:95, botSpd:0.89 },
  { id:15, name:"Blade Alley", seed:25161, target:2450, maxFoes:8, bruteChance:0.24, hpMul:1.08, hearts:3, gapMax:100, riseMax:96, botSpd:0.90 },
  { id:16, name:"Dust Valley", seed:26171, target:2500, maxFoes:8, bruteChance:0.24, hpMul:1.10, hearts:3, gapMax:102, riseMax:96, botSpd:0.90 },
  { id:17, name:"Stone Steps", seed:27181, target:2550, maxFoes:8, bruteChance:0.26, hpMul:1.12, hearts:3, gapMax:104, riseMax:97, botSpd:0.90 },
  { id:18, name:"Raider Camp", seed:28191, target:2600, maxFoes:9, bruteChance:0.26, hpMul:1.14, hearts:3, gapMax:104, riseMax:98, botSpd:0.91 },
  { id:19, name:"Night March", seed:29201, target:2650, maxFoes:9, bruteChance:0.28, hpMul:1.16, hearts:3, gapMax:106, riseMax:98, botSpd:0.91 },
  { id:20, name:"Banner Hill", seed:30211, target:2700, maxFoes:9, bruteChance:0.28, hpMul:1.18, hearts:3, gapMax:106, riseMax:100, botSpd:0.92 },
  { id:21, name:"Scarlet Pass", seed:31221, target:2750, maxFoes:9, bruteChance:0.30, hpMul:1.20, hearts:2, gapMax:108, riseMax:100, botSpd:0.92 },
  { id:22, name:"Crimson Fork", seed:32231, target:2800, maxFoes:10, bruteChance:0.30, hpMul:1.22, hearts:2, gapMax:108, riseMax:100, botSpd:0.93 },
  { id:23, name:"Boulder Gap", seed:33241, target:2850, maxFoes:10, bruteChance:0.31, hpMul:1.24, hearts:2, gapMax:110, riseMax:100, botSpd:0.93 },
  { id:24, name:"Fang Ridge", seed:34251, target:2900, maxFoes:10, bruteChance:0.31, hpMul:1.26, hearts:2, gapMax:110, riseMax:102, botSpd:0.93 },
  { id:25, name:"Iron Patrol", seed:35261, target:2950, maxFoes:10, bruteChance:0.32, hpMul:1.28, hearts:2, gapMax:112, riseMax:102, botSpd:0.94 },
  { id:26, name:"Ash Plains", seed:36271, target:3000, maxFoes:10, bruteChance:0.32, hpMul:1.30, hearts:2, gapMax:112, riseMax:102, botSpd:0.94 },
  { id:27, name:"Skull Bridge", seed:37281, target:3050, maxFoes:11, bruteChance:0.33, hpMul:1.32, hearts:2, gapMax:114, riseMax:104, botSpd:0.94 },
  { id:28, name:"Double Trouble", seed:38291, target:3100, maxFoes:11, bruteChance:0.33, hpMul:1.34, hearts:2, gapMax:114, riseMax:104, botSpd:0.95 },
  { id:29, name:"Spear Wind", seed:39301, target:3150, maxFoes:11, bruteChance:0.34, hpMul:1.36, hearts:2, gapMax:116, riseMax:104, botSpd:0.95 },
  { id:30, name:"War Drums", seed:40311, target:3200, maxFoes:11, bruteChance:0.34, hpMul:1.38, hearts:2, gapMax:116, riseMax:104, botSpd:0.95 },
  { id:31, name:"Rift Run", seed:41321, target:3250, maxFoes:11, bruteChance:0.35, hpMul:1.40, hearts:2, gapMax:118, riseMax:105, botSpd:0.96 },
  { id:32, name:"Grunt Gauntlet", seed:42331, target:3300, maxFoes:12, bruteChance:0.35, hpMul:1.42, hearts:2, gapMax:118, riseMax:105, botSpd:0.96 },
  { id:33, name:"Brute Parade", seed:43341, target:3350, maxFoes:12, bruteChance:0.36, hpMul:1.44, hearts:2, gapMax:120, riseMax:106, botSpd:0.96 },
  { id:34, name:"Misty Cliff", seed:44351, target:3400, maxFoes:12, bruteChance:0.36, hpMul:1.46, hearts:2, gapMax:120, riseMax:106, botSpd:0.97 },
  { id:35, name:"Shatter Pass", seed:45361, target:3450, maxFoes:12, bruteChance:0.37, hpMul:1.48, hearts:2, gapMax:120, riseMax:106, botSpd:0.97 },
  { id:36, name:"Blood Trail", seed:46371, target:3500, maxFoes:12, bruteChance:0.37, hpMul:1.50, hearts:2, gapMax:122, riseMax:107, botSpd:0.97 },
  { id:37, name:"Storm Step", seed:47381, target:3550, maxFoes:12, bruteChance:0.38, hpMul:1.52, hearts:2, gapMax:122, riseMax:107, botSpd:0.98 },
  { id:38, name:"Razor Edge", seed:48391, target:3600, maxFoes:13, bruteChance:0.38, hpMul:1.54, hearts:2, gapMax:124, riseMax:108, botSpd:0.98 },
  { id:39, name:"Siege Road", seed:49401, target:3650, maxFoes:13, bruteChance:0.39, hpMul:1.56, hearts:2, gapMax:124, riseMax:108, botSpd:0.98 },
  { id:40, name:"Midway Fort", seed:50411, target:3700, maxFoes:13, bruteChance:0.39, hpMul:1.58, hearts:2, gapMax:124, riseMax:108, botSpd:0.99 },
  { id:41, name:"Dark Trench", seed:51421, target:3720, maxFoes:13, bruteChance:0.40, hpMul:1.62, hearts:2, gapMax:126, riseMax:108, botSpd:0.99 },
  { id:42, name:"Bone Yard", seed:52431, target:3740, maxFoes:13, bruteChance:0.40, hpMul:1.66, hearts:2, gapMax:126, riseMax:109, botSpd:0.99 },
  { id:43, name:"Viper Nest", seed:53441, target:3760, maxFoes:13, bruteChance:0.41, hpMul:1.70, hearts:2, gapMax:128, riseMax:109, botSpd:1.00 },
  { id:44, name:"Iron Gorge", seed:54451, target:3780, maxFoes:13, bruteChance:0.41, hpMul:1.74, hearts:2, gapMax:128, riseMax:109, botSpd:1.00 },
  { id:45, name:"Blazing Mile", seed:55461, target:3800, maxFoes:14, bruteChance:0.42, hpMul:1.78, hearts:2, gapMax:128, riseMax:110, botSpd:1.00 },
  { id:46, name:"Thunder Step", seed:56471, target:3820, maxFoes:14, bruteChance:0.42, hpMul:1.82, hearts:2, gapMax:130, riseMax:110, botSpd:1.01 },
  { id:47, name:"Warlord Path", seed:57481, target:3840, maxFoes:14, bruteChance:0.43, hpMul:1.86, hearts:2, gapMax:130, riseMax:110, botSpd:1.01 },
  { id:48, name:"Fallen Gate", seed:58491, target:3860, maxFoes:14, bruteChance:0.43, hpMul:1.90, hearts:2, gapMax:130, riseMax:110, botSpd:1.01 },
  { id:49, name:"Savage Run", seed:59501, target:3880, maxFoes:14, bruteChance:0.44, hpMul:1.94, hearts:2, gapMax:132, riseMax:110, botSpd:1.02 },
  { id:50, name:"Arena of Ash", seed:60511, target:3900, maxFoes:14, bruteChance:0.44, hpMul:1.98, hearts:2, gapMax:132, riseMax:110, botSpd:1.02 },
  { id:51, name:"Crimson Siege", seed:61521, target:3920, maxFoes:14, bruteChance:0.44, hpMul:2.02, hearts:2, gapMax:132, riseMax:110, botSpd:1.02 },
  { id:52, name:"Grave Sprint", seed:62531, target:3940, maxFoes:14, bruteChance:0.45, hpMul:2.06, hearts:2, gapMax:132, riseMax:112, botSpd:1.03 },
  { id:53, name:"Hollow Pass", seed:63541, target:3960, maxFoes:14, bruteChance:0.45, hpMul:2.10, hearts:2, gapMax:134, riseMax:112, botSpd:1.03 },
  { id:54, name:"Brute Valley", seed:64551, target:3980, maxFoes:14, bruteChance:0.45, hpMul:2.14, hearts:2, gapMax:134, riseMax:112, botSpd:1.03 },
  { id:55, name:"Doom Bridge", seed:65561, target:4000, maxFoes:14, bruteChance:0.46, hpMul:2.18, hearts:2, gapMax:134, riseMax:112, botSpd:1.04 },
  { id:56, name:"Night Raid", seed:66571, target:4020, maxFoes:14, bruteChance:0.46, hpMul:2.22, hearts:2, gapMax:134, riseMax:112, botSpd:1.04 },
  { id:57, name:"Flame Road", seed:67581, target:4040, maxFoes:14, bruteChance:0.46, hpMul:2.26, hearts:2, gapMax:136, riseMax:112, botSpd:1.04 },
  { id:58, name:"Spike Fields", seed:68591, target:4060, maxFoes:14, bruteChance:0.47, hpMul:2.30, hearts:2, gapMax:136, riseMax:112, botSpd:1.05 },
  { id:59, name:"Chain Gorge", seed:69601, target:4080, maxFoes:14, bruteChance:0.47, hpMul:2.34, hearts:2, gapMax:136, riseMax:114, botSpd:1.05 },
  { id:60, name:"Warden Line", seed:70611, target:4100, maxFoes:14, bruteChance:0.47, hpMul:2.38, hearts:1, gapMax:136, riseMax:114, botSpd:1.05 },
  { id:61, name:"Hellstride", seed:71621, target:4100, maxFoes:14, bruteChance:0.48, hpMul:2.42, hearts:1, gapMax:136, riseMax:114, botSpd:1.06 },
  { id:62, name:"Skull March", seed:72631, target:4110, maxFoes:14, bruteChance:0.48, hpMul:2.46, hearts:1, gapMax:138, riseMax:114, botSpd:1.06 },
  { id:63, name:"Iron Storm", seed:73641, target:4120, maxFoes:14, bruteChance:0.48, hpMul:2.50, hearts:1, gapMax:138, riseMax:114, botSpd:1.06 },
  { id:64, name:"Ruin Dash", seed:74651, target:4130, maxFoes:14, bruteChance:0.49, hpMul:2.54, hearts:1, gapMax:138, riseMax:114, botSpd:1.07 },
  { id:65, name:"Blood Rampart", seed:75661, target:4140, maxFoes:14, bruteChance:0.49, hpMul:2.58, hearts:1, gapMax:138, riseMax:116, botSpd:1.07 },
  { id:66, name:"Ashen War", seed:76671, target:4150, maxFoes:14, bruteChance:0.49, hpMul:2.62, hearts:1, gapMax:138, riseMax:116, botSpd:1.07 },
  { id:67, name:"Void Step", seed:77681, target:4160, maxFoes:14, bruteChance:0.50, hpMul:2.66, hearts:1, gapMax:140, riseMax:116, botSpd:1.08 },
  { id:68, name:"Dread Mile", seed:78691, target:4170, maxFoes:14, bruteChance:0.50, hpMul:2.70, hearts:1, gapMax:140, riseMax:116, botSpd:1.08 },
  { id:69, name:"Titan Gate", seed:79701, target:4180, maxFoes:14, bruteChance:0.50, hpMul:2.74, hearts:1, gapMax:140, riseMax:116, botSpd:1.08 },
  { id:70, name:"No Mercy", seed:80711, target:4190, maxFoes:14, bruteChance:0.50, hpMul:2.78, hearts:1, gapMax:140, riseMax:116, botSpd:1.09 },
  { id:71, name:"Black Banner", seed:81721, target:4200, maxFoes:14, bruteChance:0.51, hpMul:2.82, hearts:1, gapMax:140, riseMax:116, botSpd:1.09 },
  { id:72, name:"Fury Lane", seed:82731, target:4200, maxFoes:14, bruteChance:0.51, hpMul:2.86, hearts:1, gapMax:140, riseMax:118, botSpd:1.09 },
  { id:73, name:"Grim Crossing", seed:83741, target:4200, maxFoes:14, bruteChance:0.51, hpMul:2.90, hearts:1, gapMax:140, riseMax:118, botSpd:1.10 },
  { id:74, name:"Bone Storm", seed:84751, target:4200, maxFoes:14, bruteChance:0.52, hpMul:2.94, hearts:1, gapMax:140, riseMax:118, botSpd:1.10 },
  { id:75, name:"Scar Frontier", seed:85761, target:4200, maxFoes:14, bruteChance:0.52, hpMul:2.98, hearts:1, gapMax:140, riseMax:118, botSpd:1.10 },
  { id:76, name:"Rage Plateau", seed:86771, target:4200, maxFoes:14, bruteChance:0.52, hpMul:3.02, hearts:1, gapMax:140, riseMax:118, botSpd:1.11 },
  { id:77, name:"Wreck Route", seed:87781, target:4200, maxFoes:14, bruteChance:0.53, hpMul:3.06, hearts:1, gapMax:140, riseMax:118, botSpd:1.11 },
  { id:78, name:"Death Sprint", seed:88791, target:4200, maxFoes:14, bruteChance:0.53, hpMul:3.10, hearts:1, gapMax:140, riseMax:118, botSpd:1.11 },
  { id:79, name:"Chaos Ridge", seed:89801, target:4200, maxFoes:14, bruteChance:0.53, hpMul:3.14, hearts:1, gapMax:140, riseMax:118, botSpd:1.12 },
  { id:80, name:"Last Charge", seed:90811, target:4200, maxFoes:14, bruteChance:0.54, hpMul:3.18, hearts:1, gapMax:140, riseMax:120, botSpd:1.12 },
  { id:81, name:"Nightmare Mile", seed:91821, target:4200, maxFoes:14, bruteChance:0.54, hpMul:3.24, hearts:1, gapMax:140, riseMax:120, botSpd:1.12 },
  { id:82, name:"Brute Dominion", seed:92831, target:4200, maxFoes:14, bruteChance:0.55, hpMul:3.30, hearts:1, gapMax:140, riseMax:120, botSpd:1.13 },
  { id:83, name:"Shattered Sky", seed:93841, target:4200, maxFoes:14, bruteChance:0.55, hpMul:3.36, hearts:1, gapMax:140, riseMax:120, botSpd:1.13 },
  { id:84, name:"Red Horizon", seed:94851, target:4200, maxFoes:14, bruteChance:0.56, hpMul:3.42, hearts:1, gapMax:140, riseMax:120, botSpd:1.13 },
  { id:85, name:"Iron Tyrant", seed:95861, target:4200, maxFoes:14, bruteChance:0.56, hpMul:3.48, hearts:1, gapMax:140, riseMax:120, botSpd:1.14 },
  { id:86, name:"Grave Horizon", seed:96871, target:4200, maxFoes:14, bruteChance:0.57, hpMul:3.54, hearts:1, gapMax:140, riseMax:120, botSpd:1.14 },
  { id:87, name:"Vengeance Run", seed:97881, target:4200, maxFoes:14, bruteChance:0.57, hpMul:3.60, hearts:1, gapMax:140, riseMax:120, botSpd:1.14 },
  { id:88, name:"Doom March", seed:98891, target:4200, maxFoes:14, bruteChance:0.58, hpMul:3.66, hearts:1, gapMax:140, riseMax:120, botSpd:1.15 },
  { id:89, name:"Abyss Road", seed:99901, target:4200, maxFoes:14, bruteChance:0.58, hpMul:3.72, hearts:1, gapMax:140, riseMax:120, botSpd:1.15 },
  { id:90, name:"Hell Banner", seed:100911, target:4200, maxFoes:14, bruteChance:0.59, hpMul:3.78, hearts:1, gapMax:140, riseMax:120, botSpd:1.15 },
  { id:91, name:"Crimson Abyss", seed:101921, target:4200, maxFoes:14, bruteChance:0.60, hpMul:3.86, hearts:1, gapMax:140, riseMax:120, botSpd:1.16 },
  { id:92, name:"Bone Emperor", seed:102931, target:4200, maxFoes:14, bruteChance:0.60, hpMul:3.94, hearts:1, gapMax:140, riseMax:120, botSpd:1.16 },
  { id:93, name:"Ruin King", seed:103941, target:4200, maxFoes:14, bruteChance:0.61, hpMul:4.02, hearts:1, gapMax:140, riseMax:120, botSpd:1.16 },
  { id:94, name:"Scar Warlord", seed:104951, target:4200, maxFoes:14, bruteChance:0.62, hpMul:4.10, hearts:1, gapMax:140, riseMax:120, botSpd:1.17 },
  { id:95, name:"Ash Tyrant", seed:105961, target:4200, maxFoes:14, bruteChance:0.63, hpMul:4.18, hearts:1, gapMax:140, riseMax:120, botSpd:1.17 },
  { id:96, name:"Final Gauntlet", seed:106971, target:4200, maxFoes:14, bruteChance:0.64, hpMul:4.26, hearts:1, gapMax:140, riseMax:120, botSpd:1.17 },
  { id:97, name:"Blood Crown", seed:107981, target:4200, maxFoes:14, bruteChance:0.65, hpMul:4.34, hearts:1, gapMax:140, riseMax:120, botSpd:1.18 },
  { id:98, name:"Doom Sovereign", seed:108991, target:4200, maxFoes:14, bruteChance:0.66, hpMul:4.42, hearts:1, gapMax:140, riseMax:120, botSpd:1.18 },
  { id:99, name:"Last Bastion", seed:110001, target:4200, maxFoes:14, bruteChance:0.68, hpMul:4.52, hearts:1, gapMax:140, riseMax:120, botSpd:1.19 },
  { id:100, name:"Grand Champion", seed:111011, target:4200, maxFoes:14, bruteChance:0.70, hpMul:4.64, hearts:1, gapMax:140, riseMax:120, botSpd:1.20 }
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const stickmanHackSlashCampaign: LevelCampaign<HackLevelDef> = {
  gameId: "stickman-hack-slash",
  levels: staticLevels("stickman-hack-slash", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `stickman-hack-slash-${String(index).padStart(3, "0")}`,
      index,
      difficulty: 10,
      data: generateCampaignLevel(index),
    };
  },
};

/** Level definition for a 1-based campaign index (static 1-100, generated 101+). */
export function levelConfig(index: number): HackLevelDef {
  return getLevel(stickmanHackSlashCampaign, Math.max(1, Math.floor(index))).data;
}

/*
 * Campaign data for Uno. Levels 1-100 are the legacy handcrafted table
 * (extracted from the LEVELS array in Gaming/uno.js); 101+ is the legacy
 * deterministic endless generator (seeded, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";

export const CAMPAIGN_LEVELS = 100;
export const SKILL_LABEL = ["Casual", "Smart", "Sharp"] as const;

export interface UnoLevel {
  name: string;
  seed: number;
  /** Table size, 2-4 (one human plus bots, or two humans in pass & play). */
  players: number;
  /** Bot skill 0 casual, 1 smart, 2 sharp. */
  skill: number;
  objective: string;
  endless?: boolean;
}

interface LegacyLevel extends UnoLevel {
  id: number;
}

/* Extracted programmatically from Gaming/uno.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  { id: 1, name: "First Shuffle", seed: 1015709, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 2, name: "Color Match", seed: 2024752, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 3, name: "Number Line", seed: 3013399, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 4, name: "Action Intro", seed: 4011218, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 5, name: "Wild Card", seed: 5011089, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 6, name: "Quick Draw", seed: 6008908, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 7, name: "Turn Around", seed: 7008779, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 8, name: "Double Trouble", seed: 8007622, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 9, name: "Color Switch", seed: 9005445, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 10, name: "Opening Hand", seed: 10005312, players: 2, skill: 0, objective: "Win a 1v1 duel against a casual bot." },
  { id: 11, name: "Duel Warmup", seed: 11003199, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
  { id: 12, name: "Rival Deal", seed: 12003066, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
  { id: 13, name: "Side by Side", seed: 13000889, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
  { id: 14, name: "Steady Pace", seed: 14000756, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
  { id: 15, name: "Head to Head", seed: 14998579, players: 2, skill: 0, objective: "Beat 1 bot in a duel scenario." },
  { id: 16, name: "Smart Rival", seed: 16113407, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
  { id: 17, name: "Counter Play", seed: 16953476, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
  { id: 18, name: "Tight Hand", seed: 18054721, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
  { id: 19, name: "Last Card", seed: 18889742, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
  { id: 20, name: "Duel Master", seed: 19987403, players: 2, skill: 1, objective: "Beat 1 bot in a duel scenario." },
  { id: 21, name: "Third Player", seed: 21132993, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 22, name: "Table Opens", seed: 21906468, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 23, name: "Three-Way", seed: 23003619, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 24, name: "Round Robin", seed: 24101806, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 25, name: "Crowded Table", seed: 24939885, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 26, name: "Middle Seat", seed: 26038056, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 27, name: "Triple Threat", seed: 26872055, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 28, name: "Color Clash", seed: 27970226, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 29, name: "Action Chain", seed: 29062257, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 30, name: "Triad Tactics", seed: 29898300, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 31, name: "Three Smart", seed: 30995451, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 32, name: "Hand Pressure", seed: 32095622, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 33, name: "Skip Trap", seed: 32931653, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 34, name: "Reverse Turn", seed: 34027776, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 35, name: "Trio Finale", seed: 35125967, players: 3, skill: 1, objective: "Win a 3-player table against 2 bots." },
  { id: 36, name: "Sharper Minds", seed: 35955850, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
  { id: 37, name: "Tactical Trio", seed: 37054025, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
  { id: 38, name: "Wild Swing", seed: 37888020, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
  { id: 39, name: "Draw Pile", seed: 38989267, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
  { id: 40, name: "Fast Hands", seed: 40087454, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
  { id: 41, name: "Color Lock", seed: 40921437, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
  { id: 42, name: "Risky Play", seed: 42019608, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
  { id: 43, name: "Sharp Turn", seed: 43111591, players: 3, skill: 1, objective: "Outplay 2 bots at a 3-player table." },
  { id: 44, name: "Triple Sharp", seed: 43838843, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
  { id: 45, name: "Mind Games", seed: 44903224, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
  { id: 46, name: "Pressure Point", seed: 46032629, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
  { id: 47, name: "Combo Breaker", seed: 47097010, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
  { id: 48, name: "Close Call", seed: 48226927, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
  { id: 49, name: "No Mercy", seed: 48767020, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
  { id: 50, name: "Trio Summit", seed: 49905641, players: 3, skill: 2, objective: "Outplay 2 bots at a 3-player table." },
  { id: 51, name: "Full Table", seed: 50866060, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 52, name: "Four Seats", seed: 52126025, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 53, name: "Table Talk", seed: 53125898, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 54, name: "Open Deal", seed: 53866231, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 55, name: "Four-Way Race", seed: 54864048, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 56, name: "Crowd Control", seed: 55863933, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 57, name: "Color Storm", seed: 57136190, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 58, name: "Action Storm", seed: 58136571, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 59, name: "Hand Juggle", seed: 59134372, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 60, name: "Table Tension", seed: 59883289, players: 4, skill: 1, objective: "Win a full 4-player table against 3 bots." },
  { id: 61, name: "Sharp Table", seed: 60908569, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 62, name: "Four Sharp", seed: 61972948, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 63, name: "Quick Hands", seed: 63103891, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 64, name: "Wild Pressure", seed: 64175406, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 65, name: "Skip Chain", seed: 64782061, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 66, name: "Reverse Storm", seed: 65845416, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 67, name: "Draw Stack", seed: 66976359, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 68, name: "Tight Finish", seed: 68039714, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 69, name: "Card Count", seed: 69169633, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 70, name: "Table Master", seed: 70235068, players: 4, skill: 2, objective: "Win a full 4-player table against 3 bots." },
  { id: 71, name: "Elite Four", seed: 70831483, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 72, name: "Sharp Eyes", seed: 71896886, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 73, name: "No Room", seed: 73025781, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 74, name: "Power Play", seed: 74091184, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 75, name: "Calculated Risk", seed: 75220047, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 76, name: "Wild Gamble", seed: 75761162, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 77, name: "Color War", seed: 76891081, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 78, name: "Action War", seed: 77962628, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 79, name: "Final Push", seed: 79093571, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 80, name: "Sharp Summit", seed: 80156958, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 81, name: "Endgame Prep", seed: 80750325, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 82, name: "Hard Deal", seed: 81826968, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 83, name: "Narrow Win", seed: 82957911, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 84, name: "Bot Gauntlet", seed: 84021266, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 85, name: "Sharp Gauntlet", seed: 85110225, players: 4, skill: 2, objective: "Defeat 3 sharp bots in a 4-player match." },
  { id: 86, name: "Elite Deal", seed: 86241132, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 87, name: "Grand Table", seed: 86780203, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 88, name: "Master Hand", seed: 87911142, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 89, name: "Pressure Cooker", seed: 88974501, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 90, name: "Iron Will", seed: 90105440, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 91, name: "Penultimate I", seed: 91168831, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 92, name: "Penultimate II", seed: 91782650, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 93, name: "Penultimate III", seed: 92848057, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 94, name: "Penultimate IV", seed: 93976948, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 95, name: "Penultimate V", seed: 95042355, players: 4, skill: 2, objective: "Survive an elite 4-player scenario." },
  { id: 96, name: "Finale I", seed: 96171214, players: 4, skill: 2, objective: "Conquer finale scenario 96 against 3 sharp bots." },
  { id: 97, name: "Finale II", seed: 97236621, players: 4, skill: 2, objective: "Conquer finale scenario 97 against 3 sharp bots." },
  { id: 98, name: "Finale III", seed: 97841224, players: 4, skill: 2, objective: "Conquer finale scenario 98 against 3 sharp bots." },
  { id: 99, name: "Finale IV", seed: 98906631, players: 4, skill: 2, objective: "Conquer finale scenario 99 against 3 sharp bots." },
  { id: 100, name: "Grand Finale", seed: 100028354, players: 4, skill: 2, objective: "Conquer finale scenario 100 against 3 sharp bots." },
];

function toLevel(entry: LegacyLevel): UnoLevel {
  return {
    name: entry.name,
    seed: entry.seed,
    players: entry.players,
    skill: entry.skill,
    objective: entry.objective,
  };
}

/** Rough 1-10 curve from the legacy bot skill and table size. */
function difficultyFor(index: number): number {
  const entry = LEGACY_LEVELS[index - 1];
  if (!entry) return 10;
  const skillBase = entry.skill === 0 ? 2 : entry.skill === 1 ? 5 : 8;
  return Math.max(1, Math.min(10, skillBase + (entry.players - 2)));
}

/** Legacy endless generator, ported 1:1 from endlessLevelConfig() in uno.js. */
export function generateEndlessLevel(index: number): UnoLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.trunc(index) || 0);
  const extra = n - CAMPAIGN_LEVELS;
  const seed = (((n * 1103515245 + 12345) >>> 0) ^ ((extra * 2654435761) >>> 0)) >>> 0;
  const players = extra % 7 === 0 ? 3 : 4;
  return {
    name: `Endless ${n}`,
    seed,
    players,
    skill: 2,
    objective: `Win endless scenario ${n} against ${players - 1} sharp bots.`,
    endless: true,
  };
}

export const unoCampaign: LevelCampaign<UnoLevel> = {
  gameId: "uno",
  levels: staticLevels("uno", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `uno-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): UnoLevel {
  return getLevel(unoCampaign, Math.max(1, Math.trunc(index) || 1)).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index}` : `${index}/${CAMPAIGN_LEVELS}`;
}

/*
 * One Page Quest campaign: 100 handcrafted encounters ported from
 * Gaming/one-page-quest.js, then the deterministic endless generator at 101+.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_LEVELS,
  type ActiveLevel,
  type QuestLevelDef,
  generateEndlessLevel,
} from "./logic";

export { CAMPAIGN_LEVELS };

/* Ported verbatim from Gaming/one-page-quest.js (100 handcrafted encounters).
 * Every 4 levels form a chapter: 3 minions then a boss; acts cycle 1-2-3. */
export const LEGACY_LEVELS: readonly QuestLevelDef[] = [
  // Level 1
  { act: 1, name: "Spore Lurker", threshold: 25, boss: false, note: "A lurking mushroom.", reward: { gold: 2, chest: false }, event: "none" },
  // Level 2
  { act: 1, name: "Mycelium Brute", threshold: 50, boss: false, note: "A thick spore body.", reward: { gold: 3, chest: false }, event: "none" },
  // Level 3
  { act: 1, name: "Mushroom Herder", threshold: 75, boss: false, note: "A mushroom herder.", reward: { gold: 4, chest: false }, event: "greed" },
  // Level 4 — boss
  { act: 1, name: "Mushroom Farm Escape", threshold: 150, boss: true, note: "Without a Critical Victory, every combo drops 1 level.", reward: { gold: 8, chest: true }, event: "none" },
  // Level 5
  { act: 2, name: "Siren's Suitor", threshold: 200, boss: false, note: "Even faces give no ACC.", reward: { gold: 5, chest: false }, event: "none" },
  // Level 6
  { act: 2, name: "Coral Songstress", threshold: 300, boss: false, note: "Even faces give no ACC.", reward: { gold: 6, chest: false }, event: "haste" },
  // Level 7
  { act: 2, name: "Reef Chorus", threshold: 400, boss: false, note: "Even faces give no ACC.", reward: { gold: 7, chest: false }, event: "none" },
  // Level 8 — boss
  { act: 2, name: "Siren's Irresistible Song", threshold: 600, boss: true, note: "Even faces give no ACC.", reward: { gold: 12, chest: true }, event: "bounty" },
  // Level 9
  { act: 3, name: "Dragon Whelp", threshold: 800, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 8, chest: false }, event: "none" },
  // Level 10
  { act: 3, name: "Hoard Keeper", threshold: 1100, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 9, chest: false }, event: "greed" },
  // Level 11
  { act: 3, name: "Cinder Wyrm", threshold: 1400, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 10, chest: false }, event: "none" },
  // Level 12 — boss
  { act: 3, name: "Greedy Dragon's Covetousness", threshold: 2000, boss: true, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 18, chest: true }, event: "shield" },
  // Level 13
  { act: 1, name: "Sand Skitter", threshold: 2300, boss: false, note: "A swift desert beetle.", reward: { gold: 10, chest: false }, event: "haste" },
  // Level 14
  { act: 1, name: "Rust Scorpion", threshold: 2600, boss: false, note: "Rusty pincers.", reward: { gold: 11, chest: false }, event: "none" },
  // Level 15
  { act: 1, name: "Dune Raider", threshold: 2900, boss: false, note: "A sandstorm raider.", reward: { gold: 12, chest: false }, event: "blood" },
  // Level 16 — boss
  { act: 1, name: "Iron Scarab King", threshold: 3400, boss: true, note: "Without a Critical Victory, every combo drops 1 level.", reward: { gold: 20, chest: true }, event: "bounty" },
  // Level 17
  { act: 2, name: "Frost Ghoul", threshold: 3800, boss: false, note: "Even faces give no ACC.", reward: { gold: 12, chest: false }, event: "curse" },
  // Level 18
  { act: 2, name: "Ice Wraith", threshold: 4200, boss: false, note: "Even faces give no ACC.", reward: { gold: 13, chest: false }, event: "none" },
  // Level 19
  { act: 2, name: "Crypt Binder", threshold: 4600, boss: false, note: "Even faces give no ACC.", reward: { gold: 14, chest: false }, event: "haste" },
  // Level 20 — boss
  { act: 2, name: "Lich of the Pale Choir", threshold: 5200, boss: true, note: "Even faces give no ACC.", reward: { gold: 22, chest: true }, event: "shield" },
  // Level 21
  { act: 3, name: "Spark Imp", threshold: 5700, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 14, chest: false }, event: "none" },
  // Level 22
  { act: 3, name: "Thunder Acolyte", threshold: 6200, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 15, chest: false }, event: "blood" },
  // Level 23
  { act: 3, name: "Storm Knight", threshold: 6800, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 16, chest: false }, event: "none" },
  // Level 24 — boss
  { act: 3, name: "Tempest Archon", threshold: 7600, boss: true, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 24, chest: true }, event: "bounty" },
  // Level 25
  { act: 1, name: "Bog Cinder", threshold: 8200, boss: false, note: "Living embers in the mire.", reward: { gold: 16, chest: false }, event: "greed" },
  // Level 26
  { act: 1, name: "Ash Leech", threshold: 8800, boss: false, note: "It drains warmth.", reward: { gold: 17, chest: false }, event: "none" },
  // Level 27
  { act: 1, name: "Mire Shaman", threshold: 9400, boss: false, note: "A smoke ritual.", reward: { gold: 18, chest: false }, event: "curse" },
  // Level 28 — boss
  { act: 1, name: "The Smoldering Maw", threshold: 10400, boss: true, note: "Without a Critical Victory, every combo drops 1 level.", reward: { gold: 26, chest: true }, event: "shield" },
  // Level 29
  { act: 2, name: "Night Stalker", threshold: 11200, boss: false, note: "Even faces give no ACC.", reward: { gold: 18, chest: false }, event: "haste" },
  // Level 30
  { act: 2, name: "Moonfang Wolf", threshold: 12000, boss: false, note: "Even faces give no ACC.", reward: { gold: 19, chest: false }, event: "none" },
  // Level 31
  { act: 2, name: "Canopy Shade", threshold: 12800, boss: false, note: "Even faces give no ACC.", reward: { gold: 20, chest: false }, event: "blood" },
  // Level 32 — boss
  { act: 2, name: "Elder Moon Owl", threshold: 14000, boss: true, note: "Even faces give no ACC.", reward: { gold: 28, chest: true }, event: "bounty" },
  // Level 33
  { act: 3, name: "Scrap Golem", threshold: 15000, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 20, chest: false }, event: "none" },
  // Level 34
  { act: 3, name: "Forge Hammerer", threshold: 16000, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 21, chest: false }, event: "greed" },
  // Level 35
  { act: 3, name: "Molten Sentinel", threshold: 17200, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 22, chest: false }, event: "none" },
  // Level 36 — boss
  { act: 3, name: "The Forgemaster", threshold: 18800, boss: true, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 30, chest: true }, event: "shield" },
  // Level 37
  { act: 1, name: "Shard Bat", threshold: 20000, boss: false, note: "Sharp crystal wings.", reward: { gold: 22, chest: false }, event: "haste" },
  // Level 38
  { act: 1, name: "Geode Crawler", threshold: 21200, boss: false, note: "A glittering shell.", reward: { gold: 23, chest: false }, event: "none" },
  // Level 39
  { act: 1, name: "Prism Stalker", threshold: 22600, boss: false, note: "It bends the light.", reward: { gold: 24, chest: false }, event: "blood" },
  // Level 40 — boss
  { act: 1, name: "Crystal Tyrant", threshold: 24400, boss: true, note: "Without a Critical Victory, every combo drops 1 level.", reward: { gold: 32, chest: true }, event: "bounty" },
  // Level 41
  { act: 2, name: "Temple Eel", threshold: 25800, boss: false, note: "Even faces give no ACC.", reward: { gold: 24, chest: false }, event: "curse" },
  // Level 42
  { act: 2, name: "Drowned Acolyte", threshold: 27400, boss: false, note: "Even faces give no ACC.", reward: { gold: 25, chest: false }, event: "none" },
  // Level 43
  { act: 2, name: "Tide Oracle", threshold: 29000, boss: false, note: "Even faces give no ACC.", reward: { gold: 26, chest: false }, event: "greed" },
  // Level 44 — boss
  { act: 2, name: "The Abyssal Idol", threshold: 31200, boss: true, note: "Even faces give no ACC.", reward: { gold: 34, chest: true }, event: "shield" },
  // Level 45
  { act: 3, name: "Gale Harpy", threshold: 33000, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 26, chest: false }, event: "haste" },
  // Level 46
  { act: 3, name: "Cloud Lancer", threshold: 34800, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 27, chest: false }, event: "none" },
  // Level 47
  { act: 3, name: "Sky Warden", threshold: 36800, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 28, chest: false }, event: "blood" },
  // Level 48 — boss
  { act: 3, name: "Stormkeep Commander", threshold: 39400, boss: true, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 36, chest: true }, event: "bounty" },
  // Level 49
  { act: 1, name: "Bone Peddler", threshold: 41400, boss: false, note: "A sly bone peddler.", reward: { gold: 28, chest: false }, event: "greed" },
  // Level 50
  { act: 1, name: "Skull Juggler", threshold: 43600, boss: false, note: "It hurls skulls.", reward: { gold: 29, chest: false }, event: "none" },
  // Level 51
  { act: 1, name: "Marrow Guard", threshold: 45800, boss: false, note: "A black-market guard.", reward: { gold: 30, chest: false }, event: "curse" },
  // Level 52 — boss
  { act: 1, name: "The Bone Merchant King", threshold: 48800, boss: true, note: "Without a Critical Victory, every combo drops 1 level.", reward: { gold: 38, chest: true }, event: "shield" },
  // Level 53
  { act: 2, name: "Vine Serpent", threshold: 51200, boss: false, note: "Even faces give no ACC.", reward: { gold: 30, chest: false }, event: "haste" },
  // Level 54
  { act: 2, name: "Thorn Druid", threshold: 53800, boss: false, note: "Even faces give no ACC.", reward: { gold: 31, chest: false }, event: "none" },
  // Level 55
  { act: 2, name: "Bramble Hydra", threshold: 56400, boss: false, note: "Even faces give no ACC.", reward: { gold: 32, chest: false }, event: "blood" },
  // Level 56 — boss
  { act: 2, name: "Heart of the Maze", threshold: 60000, boss: true, note: "Even faces give no ACC.", reward: { gold: 40, chest: true }, event: "bounty" },
  // Level 57
  { act: 3, name: "Gear Hound", threshold: 62800, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 32, chest: false }, event: "none" },
  // Level 58
  { act: 3, name: "Brass Duelist", threshold: 65800, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 33, chest: false }, event: "greed" },
  // Level 59
  { act: 3, name: "Automaton Captain", threshold: 69000, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 34, chest: false }, event: "none" },
  // Level 60 — boss
  { act: 3, name: "The Grand Mechanism", threshold: 73200, boss: true, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 42, chest: true }, event: "shield" },
  // Level 61
  { act: 1, name: "Cloak Thief", threshold: 76400, boss: false, note: "It steals from the shadows.", reward: { gold: 34, chest: false }, event: "haste" },
  // Level 62
  { act: 1, name: "Mask Assassin", threshold: 79800, boss: false, note: "A silent blade.", reward: { gold: 35, chest: false }, event: "none" },
  // Level 63
  { act: 1, name: "Smuggler Baron", threshold: 83400, boss: false, note: "Dark connections.", reward: { gold: 36, chest: false }, event: "greed" },
  // Level 64 — boss
  { act: 1, name: "The Shadow Broker", threshold: 88200, boss: true, note: "Without a Critical Victory, every combo drops 1 level.", reward: { gold: 44, chest: true }, event: "bounty" },
  // Level 65
  { act: 2, name: "Lava Slime", threshold: 92000, boss: false, note: "Even faces give no ACC.", reward: { gold: 36, chest: false }, event: "blood" },
  // Level 66
  { act: 2, name: "Basalt Brute", threshold: 96000, boss: false, note: "Even faces give no ACC.", reward: { gold: 37, chest: false }, event: "none" },
  // Level 67
  { act: 2, name: "Magma Channeler", threshold: 100200, boss: false, note: "Even faces give no ACC.", reward: { gold: 38, chest: false }, event: "curse" },
  // Level 68 — boss
  { act: 2, name: "Volcano Heart", threshold: 105800, boss: true, note: "Even faces give no ACC.", reward: { gold: 46, chest: true }, event: "shield" },
  // Level 69
  { act: 3, name: "Fallen Starling", threshold: 110200, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 38, chest: false }, event: "haste" },
  // Level 70
  { act: 3, name: "Meteor Golem", threshold: 114800, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 39, chest: false }, event: "none" },
  // Level 71
  { act: 3, name: "Void-Touched Knight", threshold: 119600, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 40, chest: false }, event: "blood" },
  // Level 72 — boss
  { act: 3, name: "The Star Eater", threshold: 126200, boss: true, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 48, chest: true }, event: "bounty" },
  // Level 73
  { act: 1, name: "Sanctum Sentinel", threshold: 131200, boss: false, note: "A living guardian statue.", reward: { gold: 40, chest: false }, event: "none" },
  // Level 74
  { act: 1, name: "Ivory Priest", threshold: 136600, boss: false, note: "A burning prayer.", reward: { gold: 41, chest: false }, event: "greed" },
  // Level 75
  { act: 1, name: "Radiant Judge", threshold: 142200, boss: false, note: "A verdict of light.", reward: { gold: 42, chest: false }, event: "curse" },
  // Level 76 — boss
  { act: 1, name: "The Sanctum Avatar", threshold: 149800, boss: true, note: "Without a Critical Victory, every combo drops 1 level.", reward: { gold: 50, chest: true }, event: "shield" },
  // Level 77
  { act: 2, name: "Trench Lurker", threshold: 155600, boss: false, note: "Even faces give no ACC.", reward: { gold: 42, chest: false }, event: "haste" },
  // Level 78
  { act: 2, name: "Angler Horror", threshold: 161800, boss: false, note: "Even faces give no ACC.", reward: { gold: 43, chest: false }, event: "none" },
  // Level 79
  { act: 2, name: "Pressure Witch", threshold: 168200, boss: false, note: "Even faces give no ACC.", reward: { gold: 44, chest: false }, event: "blood" },
  // Level 80 — boss
  { act: 2, name: "Leviathan of the Deep", threshold: 177000, boss: true, note: "Even faces give no ACC.", reward: { gold: 52, chest: true }, event: "bounty" },
  // Level 81
  { act: 3, name: "Arena Challenger", threshold: 183600, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 44, chest: false }, event: "none" },
  // Level 82
  { act: 3, name: "Gilded Gladiator", threshold: 190600, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 45, chest: false }, event: "greed" },
  // Level 83
  { act: 3, name: "Champion's Echo", threshold: 198000, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 46, chest: false }, event: "none" },
  // Level 84 — boss
  { act: 3, name: "The Grand Champion", threshold: 208000, boss: true, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 54, chest: true }, event: "shield" },
  // Level 85
  { act: 1, name: "Rotten Applekin", threshold: 215600, boss: false, note: "A rotten apple on a rampage.", reward: { gold: 46, chest: false }, event: "curse" },
  // Level 86
  { act: 1, name: "Orchard Wisp", threshold: 223600, boss: false, note: "A misleading light.", reward: { gold: 47, chest: false }, event: "haste" },
  // Level 87
  { act: 1, name: "Bark Revenant", threshold: 232000, boss: false, note: "A dead tree rises.", reward: { gold: 48, chest: false }, event: "none" },
  // Level 88 — boss
  { act: 1, name: "The Withered Treant", threshold: 243400, boss: true, note: "Without a Critical Victory, every combo drops 1 level.", reward: { gold: 56, chest: true }, event: "bounty" },
  // Level 89
  { act: 2, name: "Ink Phantom", threshold: 252200, boss: false, note: "Even faces give no ACC.", reward: { gold: 48, chest: false }, event: "blood" },
  // Level 90
  { act: 2, name: "Cursed Tome", threshold: 261400, boss: false, note: "Even faces give no ACC.", reward: { gold: 49, chest: false }, event: "none" },
  // Level 91
  { act: 2, name: "Silent Librarian", threshold: 271000, boss: false, note: "Even faces give no ACC.", reward: { gold: 50, chest: false }, event: "greed" },
  // Level 92 — boss
  { act: 2, name: "The Forbidden Author", threshold: 284000, boss: true, note: "Even faces give no ACC.", reward: { gold: 58, chest: true }, event: "shield" },
  // Level 93
  { act: 3, name: "Throne Guard Drake", threshold: 294000, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 50, chest: false }, event: "haste" },
  // Level 94
  { act: 3, name: "Royal Flamecaster", threshold: 304400, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 51, chest: false }, event: "none" },
  // Level 95
  { act: 3, name: "Ancient Wyrmkin", threshold: 315400, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 52, chest: false }, event: "blood" },
  // Level 96 — boss
  { act: 3, name: "The Dragon Sovereign", threshold: 330200, boss: true, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 60, chest: true }, event: "bounty" },
  // Level 97
  { act: 1, name: "Gate Sentinel Alpha", threshold: 342000, boss: false, note: "The first gate warden.", reward: { gold: 55, chest: false }, event: "greed" },
  // Level 98
  { act: 2, name: "Gate Sentinel Beta", threshold: 354400, boss: false, note: "Even faces give no ACC.", reward: { gold: 58, chest: false }, event: "haste" },
  // Level 99
  { act: 3, name: "Gate Sentinel Omega", threshold: 367400, boss: false, note: "Equipment is off this fight, or pay 40 gold.", reward: { gold: 62, chest: false }, event: "shield" },
  // Level 100 — boss
  { act: 3, name: "The One-Page Overlord", threshold: 385000, boss: true, note: "Final campaign boss. Every rule weighs heavy.", reward: { gold: 80, chest: true }, event: "bounty" },
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, Math.ceil(index / 10)));
}

export const onePageQuestCampaign: LevelCampaign<QuestLevelDef> = {
  gameId: "one-page-quest",
  levels: staticLevels("one-page-quest", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    const last = LEGACY_LEVELS[LEGACY_LEVELS.length - 1];
    return {
      id: `one-page-quest-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index, last?.threshold ?? 385000),
    };
  },
};

/** Level definition for an index, with its campaign position attached. */
export function levelConfig(index: number): ActiveLevel {
  const n = Math.max(1, Math.floor(index));
  const envelope = getLevel(onePageQuestCampaign, n);
  return { ...envelope.data, levelNum: envelope.index, endless: envelope.index > CAMPAIGN_LEVELS };
}

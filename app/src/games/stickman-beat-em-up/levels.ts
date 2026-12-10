/*
 * Campaign data for stickman-beat-em-up. Levels 1-100 are the handcrafted
 * LEVELS table from Gaming/stickman-beat-em-up.js (extracted verbatim); 101+
 * reuses the legacy deterministic endless generator seeded by level number.
 * Each static level is expanded to plain-data city blocks at module load.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  CAMPAIGN_TOTAL,
  type BeatEmUpLevel,
  type CampaignLevelDef,
  expandCampaignLevel,
  generateEndlessLevel,
} from "./logic";

export const CAMPAIGN_LEVELS = CAMPAIGN_TOTAL;

/* Ported verbatim from Gaming/stickman-beat-em-up.js (100 handcrafted levels). */
export const LEGACY_LEVELS: readonly CampaignLevelDef[] = [

    /* 1-10 · Street warm-up */
    { id: 1, name: "First Block", blocks: [["The Alley", 760, "punk"], ["Kingpin's Den", 700, "punk"]], bossHp: 40, hp: 88, dmg: 84, spd: 90, apples: 3, target: 45 },
    { id: 2, name: "Corner Store", blocks: [["Corner Store", 780, "punk slinger"], ["Kingpin's Den", 700, "punk punk"]], bossHp: 44, hp: 90, dmg: 86, spd: 92, apples: 3, target: 50 },
    { id: 3, name: "Backlot Brawl", blocks: [["The Alley", 760, "punk*2"], ["Backlot", 800, "punk slinger"], ["Kingpin's Den", 720, "punk brute"]], bossHp: 48, hp: 92, dmg: 88, spd: 94, apples: 3, target: 60 },
    { id: 4, name: "Slinger Alley", blocks: [["The Alley", 780, "slinger punk"], ["Corner Store", 820, "punk*2"], ["Kingpin's Den", 720, "punk slinger"]], bossHp: 50, hp: 94, dmg: 89, spd: 95, apples: 3, target: 65 },
    { id: 5, name: "First Brute", blocks: [["Backlot", 800, "punk*2 slinger"], ["Kingpin's Den", 730, "brute punk"]], bossHp: 54, hp: 96, dmg: 90, spd: 96, apples: 3, target: 66 },
    { id: 6, name: "Double Gate", blocks: [["The Alley", 780, "punk slinger"], ["Corner Store", 820, "punk*2"], ["Kingpin's Den", 730, "punk*2 slinger"]], bossHp: 56, hp: 97, dmg: 91, spd: 96, apples: 3, target: 70 },
    { id: 7, name: "Market Push", blocks: [["Neon Market", 800, "punk*2"], ["Noodle Row", 840, "slinger punk"], ["Kingpin's Den", 730, "brute slinger"]], bossHp: 58, hp: 98, dmg: 92, spd: 97, apples: 3, target: 75 },
    { id: 8, name: "Pipe Dreams", blocks: [["The Alley", 800, "brute punk"], ["Backlot", 840, "punk*3"], ["Kingpin's Den", 740, "punk slinger brute"]], bossHp: 60, hp: 99, dmg: 93, spd: 97, apples: 3, target: 80 },
    { id: 9, name: "Night Watch", blocks: [["Corner Store", 820, "slinger*2 punk"], ["Noodle Row", 860, "punk*2 brute"], ["Kingpin's Den", 740, "punk*2 slinger"]], bossHp: 62, hp: 100, dmg: 94, spd: 98, apples: 3, target: 85 },
    { id: 10, name: "First Kingpin", blocks: [["Neon Market", 820, "punk*2 slinger"], ["Arcade Front", 860, "brute punk*2"], ["Kingpin's Den", 760, "punk slinger brute"]], bossHp: 66, hp: 100, dmg: 94, spd: 98, apples: 4, target: 90 },
    /* 11-20 · Neon Market */
    { id: 11, name: "Neon Gates", blocks: [["Neon Market", 820, "punk*2"], ["Noodle Row", 860, "slinger punk"], ["Kingpin's Den", 740, "punk*2"]], bossHp: 68, hp: 102, dmg: 95, spd: 99, apples: 3, target: 91 },
    { id: 12, name: "Arcade Front", blocks: [["Arcade Front", 840, "slinger*2"], ["Neon Market", 880, "punk*3"], ["Kingpin's Den", 740, "brute slinger"]], bossHp: 70, hp: 103, dmg: 96, spd: 99, apples: 3, target: 92 },
    { id: 13, name: "Chop Shop", blocks: [["The Alley", 840, "brute punk"], ["Backlot", 880, "punk*2 slinger"], ["Kingpin's Den", 750, "punk*3"]], bossHp: 72, hp: 104, dmg: 97, spd: 100, apples: 3, target: 93 },
    { id: 14, name: "Twin Slingers", blocks: [["Noodle Row", 860, "slinger*2 punk"], ["Neon Market", 900, "punk*2 brute"], ["Kingpin's Den", 750, "slinger*2 punk"]], bossHp: 74, hp: 105, dmg: 98, spd: 100, apples: 4, target: 95 },
    { id: 15, name: "Midway Market", blocks: [["Neon Market", 880, "punk*3"], ["Arcade Front", 920, "brute*2"], ["Kingpin's Den", 760, "punk slinger brute"]], bossHp: 76, hp: 106, dmg: 99, spd: 101, apples: 4, target: 100 },
    { id: 16, name: "Rooftop Climb", blocks: [["Rooftop Row", 860, "punk*2"], ["Water Tower", 900, "slinger*2"], ["Skybridge", 920, "brute punk*2"], ["Kingpin's Den", 760, "punk*2 slinger"]], bossHp: 78, hp: 107, dmg: 100, spd: 101, apples: 4, target: 105 },
    { id: 17, name: "Skybridge", blocks: [["Rooftop Row", 880, "punk*2 slinger"], ["Skybridge", 940, "brute*2"], ["Kingpin's Den", 760, "punk*3"]], bossHp: 80, hp: 108, dmg: 100, spd: 102, apples: 4, target: 106 },
    { id: 18, name: "Long Drop", blocks: [["Water Tower", 900, "slinger*2 punk"], ["Rooftop Row", 940, "punk*3 brute"], ["Kingpin's Den", 770, "brute slinger punk"]], bossHp: 82, hp: 109, dmg: 101, spd: 102, apples: 4, target: 110 },
    { id: 19, name: "Neon Overdrive", blocks: [["Neon Market", 920, "punk*3"], ["Arcade Front", 960, "brute*2 slinger"], ["Kingpin's Den", 770, "punk*2 brute"]], bossHp: 84, hp: 110, dmg: 102, spd: 103, apples: 4, target: 115 },
    { id: 20, name: "Market King", blocks: [["Neon Market", 920, "punk*2 slinger*2"], ["Arcade Front", 980, "brute*2 punk"], ["Kingpin's Den", 780, "punk*2 slinger brute"]], bossHp: 88, hp: 111, dmg: 103, spd: 103, apples: 4, target: 120 },
    /* 21-30 · Old Docks */
    { id: 21, name: "Dockside", blocks: [["Old Docks", 880, "punk*2"], ["Crate Yard", 920, "slinger punk"], ["Kingpin's Den", 760, "brute punk"]], bossHp: 88, hp: 112, dmg: 103, spd: 104, apples: 4, target: 121 },
    { id: 22, name: "Pier Nine", blocks: [["Old Docks", 900, "punk*3"], ["Pier 9", 940, "brute slinger"], ["Kingpin's Den", 770, "punk*2 slinger"]], bossHp: 90, hp: 113, dmg: 104, spd: 104, apples: 4, target: 122 },
    { id: 23, name: "Crate Maze", blocks: [["Crate Yard", 920, "punk*2 brute"], ["Old Docks", 960, "slinger*2"], ["Kingpin's Den", 780, "punk*3"]], bossHp: 92, hp: 114, dmg: 105, spd: 105, apples: 4, target: 123 },
    { id: 24, name: "Dock Workers", blocks: [["Old Docks", 940, "brute*2"], ["Pier 9", 980, "punk*3 slinger"], ["Kingpin's Den", 780, "brute punk*2"]], bossHp: 94, hp: 115, dmg: 106, spd: 105, apples: 4, target: 124 },
    { id: 25, name: "Harbor Patrol", blocks: [["Pier 9", 940, "slinger*2 punk"], ["Crate Yard", 980, "punk*2 brute"], ["Kingpin's Den", 790, "punk slinger brute"]], bossHp: 96, hp: 116, dmg: 107, spd: 106, apples: 4, target: 125 },
    { id: 26, name: "Fog Bank", blocks: [["Old Docks", 960, "punk*3"], ["Pier 9", 1000, "brute*2 slinger"], ["Kingpin's Den", 790, "punk*2 brute"]], bossHp: 98, hp: 117, dmg: 108, spd: 106, apples: 4, target: 126 },
    { id: 27, name: "Chain Yard", blocks: [["Crate Yard", 960, "brute punk*2"], ["Old Docks", 1000, "slinger*2 punk"], ["Kingpin's Den", 800, "punk*3 slinger"]], bossHp: 100, hp: 118, dmg: 108, spd: 107, apples: 4, target: 127 },
    { id: 28, name: "Midnight Cargo", blocks: [["Pier 9", 980, "punk*2 slinger*2"], ["Crate Yard", 1020, "brute*2"], ["Kingpin's Den", 800, "brute*2 punk"]], bossHp: 101, hp: 119, dmg: 109, spd: 107, apples: 4, target: 128 },
    { id: 29, name: "Dockside Duel", blocks: [["Old Docks", 980, "punk*3 brute"], ["Pier 9", 1020, "slinger*2 brute"], ["Kingpin's Den", 810, "punk*2 slinger*2"]], bossHp: 102, hp: 120, dmg: 110, spd: 108, apples: 5, target: 129 },
    { id: 30, name: "Harbor King", blocks: [["Old Docks", 1000, "brute punk*3"], ["Crate Yard", 1040, "slinger*3 punk"], ["Kingpin's Den", 820, "brute*2 slinger punk"]], bossHp: 105, hp: 121, dmg: 111, spd: 108, apples: 5, target: 130 },
    /* 31-40 · Underpass */
    { id: 31, name: "Tunnel Mouth", blocks: [["Underpass", 900, "punk*2"], ["Graffiti Wall", 940, "slinger punk"], ["Tunnel Deep", 960, "brute punk"], ["Kingpin's Den", 780, "punk*2"]], bossHp: 105, hp: 122, dmg: 111, spd: 109, apples: 4, target: 131 },
    { id: 32, name: "Concrete Echo", blocks: [["Underpass", 920, "punk*3"], ["Graffiti Wall", 960, "brute slinger"], ["Tunnel Deep", 980, "punk*2 slinger"], ["Kingpin's Den", 790, "brute*2"]], bossHp: 106, hp: 123, dmg: 112, spd: 109, apples: 4, target: 132 },
    { id: 33, name: "Low Ceiling", blocks: [["Tunnel Mouth", 900, "slinger*2"], ["Underpass", 960, "punk*2 brute"], ["Graffiti Wall", 980, "punk*3"], ["Kingpin's Den", 790, "punk slinger brute"]], bossHp: 107, hp: 124, dmg: 112, spd: 110, apples: 4, target: 133 },
    { id: 34, name: "Tag War", blocks: [["Graffiti Wall", 940, "punk*2 slinger"], ["Underpass", 980, "brute*2"], ["Tunnel Deep", 1000, "slinger*2 punk"], ["Kingpin's Den", 800, "punk*3"]], bossHp: 108, hp: 125, dmg: 113, spd: 110, apples: 4, target: 134 },
    { id: 35, name: "Blackout", blocks: [["Underpass", 960, "punk*4"], ["Tunnel Deep", 1000, "brute punk slinger"], ["Kingpin's Den", 800, "brute*2 punk"]], bossHp: 109, hp: 126, dmg: 114, spd: 111, apples: 4, target: 135 },
    { id: 36, name: "Rail Line", blocks: [["Tunnel Deep", 960, "slinger*2 punk"], ["Underpass", 1000, "punk*3"], ["Graffiti Wall", 1020, "brute*2 slinger"], ["Kingpin's Den", 810, "punk*2 brute"]], bossHp: 110, hp: 127, dmg: 114, spd: 111, apples: 4, target: 136 },
    { id: 37, name: "Maintenance", blocks: [["Underpass", 980, "brute*2 punk"], ["Tunnel Deep", 1020, "punk*3 slinger"], ["Kingpin's Den", 810, "slinger*2 brute"]], bossHp: 111, hp: 128, dmg: 115, spd: 112, apples: 4, target: 137 },
    { id: 38, name: "Flood Gate", blocks: [["Graffiti Wall", 980, "punk*2 slinger*2"], ["Underpass", 1020, "brute*3"], ["Kingpin's Den", 820, "punk*3 slinger"]], bossHp: 112, hp: 129, dmg: 116, spd: 112, apples: 5, target: 138 },
    { id: 39, name: "Last Train", blocks: [["Tunnel Deep", 1000, "punk*4"], ["Underpass", 1040, "brute*2 punk slinger"], ["Kingpin's Den", 820, "brute*2 slinger"]], bossHp: 113, hp: 130, dmg: 116, spd: 113, apples: 5, target: 139 },
    { id: 40, name: "Underpass King", blocks: [["Underpass", 1020, "brute punk*3"], ["Graffiti Wall", 1060, "slinger*3"], ["Tunnel Deep", 1080, "brute*2 punk*2"], ["Kingpin's Den", 830, "punk*2 slinger brute"]], bossHp: 116, hp: 131, dmg: 117, spd: 113, apples: 5, target: 140 },
    /* 41-50 · Rooftop Row */
    { id: 41, name: "Rooftop Run", blocks: [["Rooftop Row", 920, "punk*3"], ["Water Tower", 960, "slinger*2"], ["Skybridge", 980, "brute punk"], ["Kingpin's Den", 790, "punk*2 slinger"]], bossHp: 116, hp: 132, dmg: 117, spd: 114, apples: 4, target: 141 },
    { id: 42, name: "High Wind", blocks: [["Water Tower", 940, "punk*2 slinger"], ["Skybridge", 980, "brute*2"], ["Rooftop Row", 1000, "punk*3"], ["Kingpin's Den", 800, "brute punk*2"]], bossHp: 117, hp: 133, dmg: 118, spd: 114, apples: 4, target: 142 },
    { id: 43, name: "Antenna Row", blocks: [["Rooftop Row", 960, "slinger*2 punk"], ["Skybridge", 1000, "punk*3 brute"], ["Kingpin's Den", 800, "punk*2 slinger*2"]], bossHp: 118, hp: 134, dmg: 118, spd: 115, apples: 4, target: 143 },
    { id: 44, name: "Gap Jump", blocks: [["Skybridge", 960, "brute*2"], ["Rooftop Row", 1000, "punk*2 slinger"], ["Water Tower", 1020, "punk*4"], ["Kingpin's Den", 810, "brute*2 punk"]], bossHp: 119, hp: 135, dmg: 119, spd: 115, apples: 4, target: 144 },
    { id: 45, name: "Penthouse", blocks: [["Rooftop Row", 980, "punk*3 slinger"], ["Water Tower", 1020, "brute*2 punk"], ["Skybridge", 1040, "slinger*2 brute"], ["Kingpin's Den", 810, "punk*3 brute"]], bossHp: 120, hp: 136, dmg: 120, spd: 116, apples: 5, target: 145 },
    { id: 46, name: "Night Skyline", blocks: [["Water Tower", 1000, "punk*4"], ["Skybridge", 1040, "brute*2 slinger"], ["Kingpin's Den", 820, "punk*2 brute*2"]], bossHp: 121, hp: 137, dmg: 120, spd: 116, apples: 5, target: 146 },
    { id: 47, name: "Helipad", blocks: [["Skybridge", 1000, "slinger*3"], ["Rooftop Row", 1040, "punk*3 brute"], ["Kingpin's Den", 820, "brute*2 slinger punk"]], bossHp: 122, hp: 138, dmg: 121, spd: 117, apples: 5, target: 147 },
    { id: 48, name: "Steel Beam", blocks: [["Rooftop Row", 1020, "punk*2 slinger*2"], ["Water Tower", 1060, "brute*3"], ["Kingpin's Den", 830, "punk*3 slinger"]], bossHp: 123, hp: 139, dmg: 122, spd: 117, apples: 5, target: 148 },
    { id: 49, name: "Last Rooftop", blocks: [["Water Tower", 1040, "punk*4 slinger"], ["Skybridge", 1080, "brute*2 punk*2"], ["Kingpin's Den", 830, "brute*2 slinger*2"]], bossHp: 124, hp: 140, dmg: 122, spd: 118, apples: 5, target: 149 },
    { id: 50, name: "Rooftop King", blocks: [["Rooftop Row", 1060, "brute punk*4"], ["Water Tower", 1100, "slinger*3 brute"], ["Skybridge", 1120, "brute*3 punk*2"], ["Kingpin's Den", 840, "punk*3 slinger brute"]], bossHp: 127, hp: 141, dmg: 123, spd: 118, apples: 5, target: 150 },
    /* 51-60 · The Yard */
    { id: 51, name: "Scrap Yard", blocks: [["The Yard", 920, "punk*3"], ["Scrap Pile", 960, "brute slinger"], ["Chain Fence", 980, "slinger*2 punk"], ["Kingpin's Den", 790, "brute*2"]], bossHp: 127, hp: 142, dmg: 123, spd: 119, apples: 4, target: 151 },
    { id: 52, name: "Iron Pile", blocks: [["Scrap Pile", 940, "brute*2"], ["The Yard", 980, "punk*4"], ["Chain Fence", 1000, "slinger*2 brute"], ["Kingpin's Den", 800, "punk*3"]], bossHp: 128, hp: 143, dmg: 124, spd: 119, apples: 4, target: 152 },
    { id: 53, name: "Fence Line", blocks: [["Chain Fence", 960, "punk*2 slinger*2"], ["The Yard", 1000, "brute*2 punk"], ["Scrap Pile", 1020, "slinger*3"], ["Kingpin's Den", 800, "brute*2 slinger"]], bossHp: 129, hp: 144, dmg: 124, spd: 120, apples: 4, target: 153 },
    { id: 54, name: "Crusher", blocks: [["The Yard", 980, "brute*3"], ["Scrap Pile", 1020, "punk*4 slinger"], ["Kingpin's Den", 810, "punk*2 brute*2"]], bossHp: 130, hp: 145, dmg: 125, spd: 120, apples: 4, target: 154 },
    { id: 55, name: "Watch Dogs", blocks: [["Chain Fence", 1000, "slinger*2 punk*2"], ["The Yard", 1040, "brute*2 slinger"], ["Scrap Pile", 1060, "punk*4"], ["Kingpin's Den", 810, "brute*3 punk"]], bossHp: 131, hp: 146, dmg: 126, spd: 121, apples: 5, target: 155 },
    { id: 56, name: "Rust Storm", blocks: [["Scrap Pile", 1020, "punk*3 brute"], ["The Yard", 1060, "slinger*3 punk"], ["Kingpin's Den", 820, "brute*2 slinger*2"]], bossHp: 132, hp: 147, dmg: 126, spd: 121, apples: 5, target: 156 },
    { id: 57, name: "Chain Gang", blocks: [["The Yard", 1040, "brute*2 punk*2"], ["Chain Fence", 1080, "slinger*2 brute*2"], ["Kingpin's Den", 820, "punk*4 slinger"]], bossHp: 133, hp: 148, dmg: 127, spd: 122, apples: 5, target: 157 },
    { id: 58, name: "Heavy Metal", blocks: [["Scrap Pile", 1060, "brute*3 slinger"], ["The Yard", 1100, "punk*5"], ["Kingpin's Den", 830, "brute*3"]], bossHp: 134, hp: 149, dmg: 128, spd: 122, apples: 5, target: 158 },
    { id: 59, name: "Yard Boss", blocks: [["The Yard", 1060, "brute*2 punk*3"], ["Chain Fence", 1100, "slinger*3 brute"], ["Kingpin's Den", 830, "punk*3 slinger*2"]], bossHp: 135, hp: 150, dmg: 128, spd: 123, apples: 5, target: 159 },
    { id: 60, name: "Yard King", blocks: [["The Yard", 1080, "brute*3 punk*3"], ["Scrap Pile", 1120, "slinger*4 punk*2"], ["Kingpin's Den", 840, "brute*3 slinger*2"]], bossHp: 138, hp: 151, dmg: 129, spd: 123, apples: 5, target: 160 },
    /* 61-70 · Backstreet */
    { id: 61, name: "Dead End", blocks: [["Backstreet", 940, "punk*3"], ["Laundry Row", 980, "slinger*2"], ["The Yard", 1000, "brute punk*2"], ["Kingpin's Den", 800, "punk*2 brute"]], bossHp: 138, hp: 152, dmg: 129, spd: 124, apples: 4, target: 161 },
    { id: 62, name: "Laundry Row", blocks: [["Laundry Row", 960, "punk*2 brute"], ["Backstreet", 1000, "slinger*3"], ["Dead End", 1020, "punk*4"], ["Kingpin's Den", 810, "brute*2 slinger"]], bossHp: 139, hp: 153, dmg: 130, spd: 124, apples: 4, target: 162 },
    { id: 63, name: "Back Alley Ambush", blocks: [["Backstreet", 980, "brute*2"], ["Dead End", 1020, "punk*3 slinger"], ["Laundry Row", 1040, "slinger*2 punk*2"], ["Kingpin's Den", 810, "punk*3 brute"]], bossHp: 140, hp: 154, dmg: 130, spd: 125, apples: 4, target: 163 },
    { id: 64, name: "Washing Line", blocks: [["Laundry Row", 1000, "punk*4"], ["Backstreet", 1040, "brute*2 slinger"], ["Kingpin's Den", 820, "slinger*2 brute*2"]], bossHp: 141, hp: 155, dmg: 131, spd: 125, apples: 4, target: 164 },
    { id: 65, name: "Cutthroat", blocks: [["Dead End", 1020, "slinger*3"], ["Backstreet", 1060, "brute*3 punk"], ["Laundry Row", 1080, "punk*4 slinger"], ["Kingpin's Den", 820, "brute*2 punk*2"]], bossHp: 142, hp: 156, dmg: 132, spd: 126, apples: 5, target: 165 },
    { id: 66, name: "Night Laundry", blocks: [["Laundry Row", 1040, "punk*3 brute"], ["Dead End", 1080, "slinger*2 brute*2"], ["Kingpin's Den", 830, "punk*4 slinger"]], bossHp: 143, hp: 157, dmg: 132, spd: 126, apples: 5, target: 166 },
    { id: 67, name: "Narrow Path", blocks: [["Backstreet", 1060, "brute*2 punk*2"], ["Laundry Row", 1100, "slinger*3 punk*2"], ["Kingpin's Den", 830, "brute*3"]], bossHp: 144, hp: 158, dmg: 133, spd: 127, apples: 5, target: 167 },
    { id: 68, name: "Silent Street", blocks: [["Dead End", 1080, "punk*5"], ["Backstreet", 1120, "brute*2 slinger*2"], ["Kingpin's Den", 840, "slinger*3 brute"]], bossHp: 145, hp: 159, dmg: 134, spd: 127, apples: 5, target: 168 },
    { id: 69, name: "Backstreet War", blocks: [["Backstreet", 1080, "brute*3 punk*2"], ["Laundry Row", 1120, "slinger*3 brute"], ["Kingpin's Den", 840, "punk*4 brute*2"]], bossHp: 146, hp: 160, dmg: 134, spd: 128, apples: 5, target: 169 },
    { id: 70, name: "Backstreet King", blocks: [["Backstreet", 1100, "brute*3 punk*3"], ["Dead End", 1140, "slinger*4"], ["Laundry Row", 1160, "punk*4 slinger*2"], ["Kingpin's Den", 850, "brute*3 slinger*2"]], bossHp: 149, hp: 161, dmg: 135, spd: 128, apples: 5, target: 170 },
    /* 71-80 · Furnace Row */
    { id: 71, name: "Furnace Gate", blocks: [["Furnace Row", 960, "punk*3"], ["Boiler Room", 1000, "brute slinger"], ["Ash Court", 1020, "slinger*2 punk"], ["Kingpin's Den", 810, "brute*2"]], bossHp: 149, hp: 162, dmg: 135, spd: 129, apples: 4, target: 171 },
    { id: 72, name: "Boiler Room", blocks: [["Boiler Room", 980, "brute*2"], ["Furnace Row", 1020, "punk*4"], ["Ash Court", 1040, "slinger*3"], ["Kingpin's Den", 820, "punk*3 brute"]], bossHp: 150, hp: 163, dmg: 136, spd: 129, apples: 4, target: 172 },
    { id: 73, name: "Hot Pipes", blocks: [["Ash Court", 1000, "punk*2 slinger*2"], ["Furnace Row", 1040, "brute*2 punk"], ["Boiler Room", 1060, "slinger*2 brute"], ["Kingpin's Den", 820, "brute*2 slinger"]], bossHp: 151, hp: 164, dmg: 136, spd: 130, apples: 4, target: 173 },
    { id: 74, name: "Steam Vent", blocks: [["Furnace Row", 1020, "brute*3"], ["Ash Court", 1060, "punk*4 slinger"], ["Kingpin's Den", 830, "punk*3 brute*2"]], bossHp: 152, hp: 165, dmg: 137, spd: 130, apples: 4, target: 174 },
    { id: 75, name: "Meltdown", blocks: [["Boiler Room", 1040, "slinger*3 punk"], ["Furnace Row", 1080, "brute*2 slinger*2"], ["Ash Court", 1100, "punk*5"], ["Kingpin's Den", 830, "brute*3 punk"]], bossHp: 153, hp: 166, dmg: 138, spd: 131, apples: 5, target: 175 },
    { id: 76, name: "Ash Cloud", blocks: [["Ash Court", 1060, "punk*3 brute"], ["Boiler Room", 1100, "slinger*3 brute"], ["Kingpin's Den", 840, "brute*2 slinger*2"]], bossHp: 154, hp: 167, dmg: 138, spd: 131, apples: 5, target: 176 },
    { id: 77, name: "Iron Heat", blocks: [["Furnace Row", 1080, "brute*2 punk*2"], ["Ash Court", 1120, "slinger*2 brute*2"], ["Kingpin's Den", 840, "punk*4 slinger"]], bossHp: 155, hp: 168, dmg: 139, spd: 132, apples: 5, target: 177 },
    { id: 78, name: "Forge Line", blocks: [["Boiler Room", 1100, "brute*3 slinger"], ["Furnace Row", 1140, "punk*5"], ["Kingpin's Den", 850, "brute*3"]], bossHp: 156, hp: 169, dmg: 140, spd: 132, apples: 5, target: 178 },
    { id: 79, name: "Furnace Fury", blocks: [["Furnace Row", 1100, "brute*2 punk*3"], ["Ash Court", 1140, "slinger*3 brute"], ["Kingpin's Den", 850, "punk*3 slinger*2"]], bossHp: 157, hp: 170, dmg: 140, spd: 133, apples: 5, target: 179 },
    { id: 80, name: "Furnace King", blocks: [["Furnace Row", 1120, "brute*3 punk*3"], ["Boiler Room", 1160, "slinger*4 punk*2"], ["Ash Court", 1180, "brute*2 slinger*2"], ["Kingpin's Den", 860, "brute*3 slinger*2"]], bossHp: 160, hp: 171, dmg: 141, spd: 133, apples: 5, target: 180 },
    /* 81-90 · Kingpin Turf */
    { id: 81, name: "Gold Gate", blocks: [["Kingpin Turf", 980, "punk*3"], ["Gold Gate", 1020, "slinger*2 brute"], ["Velvet Room", 1040, "brute*2 punk"], ["Kingpin's Den", 820, "punk*2 slinger"]], bossHp: 160, hp: 172, dmg: 141, spd: 134, apples: 4, target: 181 },
    { id: 82, name: "Velvet Rope", blocks: [["Velvet Room", 1000, "brute*2"], ["Kingpin Turf", 1040, "punk*4 slinger"], ["Gold Gate", 1060, "slinger*3"], ["Kingpin's Den", 830, "brute*2 punk"]], bossHp: 161, hp: 173, dmg: 142, spd: 134, apples: 4, target: 182 },
    { id: 83, name: "Guard Post", blocks: [["Gold Gate", 1020, "punk*3 brute"], ["Velvet Room", 1060, "slinger*2 brute*2"], ["Kingpin Turf", 1080, "punk*4"], ["Kingpin's Den", 830, "brute*2 slinger"]], bossHp: 162, hp: 174, dmg: 142, spd: 135, apples: 4, target: 183 },
    { id: 84, name: "Private Club", blocks: [["Velvet Room", 1040, "brute*3"], ["Gold Gate", 1080, "punk*4 slinger"], ["Kingpin's Den", 840, "punk*3 brute*2"]], bossHp: 163, hp: 175, dmg: 143, spd: 135, apples: 4, target: 184 },
    { id: 85, name: "Enforcers", blocks: [["Kingpin Turf", 1060, "slinger*3 punk"], ["Velvet Room", 1100, "brute*2 slinger*2"], ["Gold Gate", 1120, "punk*5"], ["Kingpin's Den", 840, "brute*3 punk"]], bossHp: 164, hp: 176, dmg: 144, spd: 136, apples: 5, target: 185 },
    { id: 86, name: "Money Trail", blocks: [["Gold Gate", 1080, "punk*3 brute"], ["Kingpin Turf", 1120, "slinger*3 brute"], ["Kingpin's Den", 850, "brute*2 slinger*2"]], bossHp: 165, hp: 177, dmg: 144, spd: 136, apples: 5, target: 186 },
    { id: 87, name: "Inner Circle", blocks: [["Velvet Room", 1100, "brute*2 punk*2"], ["Kingpin Turf", 1140, "slinger*2 brute*2"], ["Kingpin's Den", 850, "punk*4 slinger"]], bossHp: 166, hp: 178, dmg: 145, spd: 137, apples: 5, target: 187 },
    { id: 88, name: "Throne Hall", blocks: [["Kingpin Turf", 1120, "brute*3 slinger"], ["Gold Gate", 1160, "punk*5"], ["Kingpin's Den", 860, "brute*3"]], bossHp: 167, hp: 179, dmg: 146, spd: 137, apples: 5, target: 188 },
    { id: 89, name: "Last Guard", blocks: [["Gold Gate", 1120, "brute*2 punk*3"], ["Velvet Room", 1160, "slinger*3 brute"], ["Kingpin's Den", 860, "punk*3 slinger*2"]], bossHp: 168, hp: 180, dmg: 146, spd: 138, apples: 5, target: 189 },
    { id: 90, name: "Turf King", blocks: [["Kingpin Turf", 1140, "brute*3 punk*3"], ["Velvet Room", 1180, "slinger*4 punk*2"], ["Gold Gate", 1200, "brute*2 slinger*2"], ["Kingpin's Den", 870, "brute*3 slinger*2"]], bossHp: 171, hp: 181, dmg: 147, spd: 138, apples: 5, target: 190 },
    /* 91-100 · Final gauntlet */
    { id: 91, name: "Final Gauntlet", blocks: [["Final Gauntlet", 1000, "punk*4"], ["Last Barricade", 1040, "brute*2 slinger"], ["Throne Approach", 1060, "slinger*3 punk"], ["Kingpin's Den", 830, "brute*2 punk"]], bossHp: 171, hp: 182, dmg: 147, spd: 139, apples: 4, target: 191 },
    { id: 92, name: "Last Barricade", blocks: [["Last Barricade", 1020, "brute*3"], ["Final Gauntlet", 1060, "punk*5 slinger"], ["Throne Approach", 1080, "slinger*3"], ["Kingpin's Den", 840, "brute*2 slinger"]], bossHp: 172, hp: 183, dmg: 148, spd: 139, apples: 4, target: 192 },
    { id: 93, name: "Throne Approach", blocks: [["Throne Approach", 1040, "punk*4 brute"], ["Last Barricade", 1080, "slinger*2 brute*2"], ["Final Gauntlet", 1100, "punk*4 slinger"], ["Kingpin's Den", 840, "brute*3 punk"]], bossHp: 173, hp: 184, dmg: 148, spd: 140, apples: 4, target: 193 },
    { id: 94, name: "Elite Guard", blocks: [["Final Gauntlet", 1060, "brute*3 slinger"], ["Throne Approach", 1100, "punk*5"], ["Kingpin's Den", 850, "brute*3"]], bossHp: 174, hp: 185, dmg: 149, spd: 140, apples: 4, target: 194 },
    { id: 95, name: "Kingpin's Elite", blocks: [["Throne Approach", 1080, "brute*2 slinger*2"], ["Last Barricade", 1120, "punk*5 slinger"], ["Kingpin's Den", 850, "slinger*3 brute*2"]], bossHp: 175, hp: 186, dmg: 150, spd: 141, apples: 5, target: 195 },
    { id: 96, name: "No Retreat", blocks: [["Final Gauntlet", 1100, "brute*3 punk*2"], ["Throne Approach", 1140, "slinger*4"], ["Kingpin's Den", 860, "brute*3 slinger"]], bossHp: 176, hp: 187, dmg: 150, spd: 141, apples: 5, target: 196 },
    { id: 97, name: "Crimson Hall", blocks: [["Last Barricade", 1120, "brute*3 slinger*2"], ["Throne Approach", 1160, "punk*6"], ["Kingpin's Den", 860, "brute*4"]], bossHp: 177, hp: 188, dmg: 151, spd: 142, apples: 5, target: 197 },
    { id: 98, name: "Kingpin's Wrath", blocks: [["Throne Approach", 1140, "brute*3 punk*3"], ["Final Gauntlet", 1180, "slinger*4 brute"], ["Kingpin's Den", 870, "punk*5 slinger*2"]], bossHp: 178, hp: 189, dmg: 152, spd: 142, apples: 5, target: 198 },
    { id: 99, name: "The Brink", blocks: [["Final Gauntlet", 1160, "brute*4 punk*2"], ["Last Barricade", 1200, "slinger*5 brute*2"], ["Throne Approach", 1220, "punk*6 slinger*2"], ["Kingpin's Den", 880, "brute*4 slinger*2"]], bossHp: 179, hp: 190, dmg: 152, spd: 143, apples: 5, target: 199 },
    { id: 100, name: "Kingpin's Last Stand", blocks: [["Final Gauntlet", 1180, "brute*3 punk*4"], ["Last Barricade", 1220, "slinger*5"], ["Throne Approach", 1240, "brute*4 punk*3"], ["Kingpin's Den", 900, "brute*3 slinger*3"]], bossHp: 182, hp: 192, dmg: 153, spd: 143, apples: 6, target: 200, mods: { playerHp: 30, first: "foes" } },
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const stickmanBeatEmUpCampaign: LevelCampaign<BeatEmUpLevel> = {
  gameId: "stickman-beat-em-up",
  levels: staticLevels(
    "stickman-beat-em-up",
    LEGACY_LEVELS.map((def) => expandCampaignLevel(def, false)),
    { difficulty: difficultyFor },
  ),
  generate(index) {
    return {
      id: `stickman-beat-em-up-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index, false),
    };
  },
};

export function levelConfig(index: number): BeatEmUpLevel {
  return getLevel(stickmanBeatEmUpCampaign, index).data;
}

/** Level name for dialogs without expanding the whole level. */
export function levelName(index: number): string {
  if (index <= CAMPAIGN_LEVELS) return LEGACY_LEVELS[index - 1]?.name ?? `Level ${index}`;
  return `Endless ${index - CAMPAIGN_LEVELS}`;
}

/*
 * Campaign data for monopoly. Levels 1-100 are the handcrafted LEVELS table
 * from Gaming/monopoly.js; 101+ is the legacy deterministic endless generator
 * (seeded, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type Difficulty, type Objective, isDifficulty } from "./logic";

export const CAMPAIGN_LEVELS = 100;

export interface MonopolyLevel {
  name: string;
  seed: number;
  difficulty: Difficulty;
  startCash: number;
  aiCash: number;
  turnLimit: number;
  potStart: number;
  objective: Objective;
  note: string;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  name: string;
  seed: number;
  difficulty: string;
  startCash: number;
  aiCash: number;
  turnLimit: number;
  potStart: number;
  objective: Objective;
  note: string;
}

/* Extracted verbatim from the LEVELS table in Gaming/monopoly.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  {
    "id": 1,
    "name": "Harborview",
    "seed": 2654435761,
    "difficulty": "easy",
    "startCash": 2160,
    "aiCash": 1220,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 2,
    "name": "Mapleford",
    "seed": 1013904226,
    "difficulty": "easy",
    "startCash": 2120,
    "aiCash": 1240,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 3,
    "name": "Sunnyvale",
    "seed": 3668339987,
    "difficulty": "easy",
    "startCash": 2080,
    "aiCash": 1260,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 4,
    "name": "Cedarport",
    "seed": 2027808452,
    "difficulty": "easy",
    "startCash": 2040,
    "aiCash": 1280,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 5,
    "name": "Riverside",
    "seed": 387276917,
    "difficulty": "easy",
    "startCash": 2000,
    "aiCash": 1300,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 6,
    "name": "Oakridge",
    "seed": 3041712678,
    "difficulty": "easy",
    "startCash": 1960,
    "aiCash": 1320,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 7,
    "name": "Willowbay",
    "seed": 1401181143,
    "difficulty": "easy",
    "startCash": 1920,
    "aiCash": 1340,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 8,
    "name": "Stonegate",
    "seed": 4055616904,
    "difficulty": "easy",
    "startCash": 1880,
    "aiCash": 1360,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 9,
    "name": "Lakeside",
    "seed": 2415085369,
    "difficulty": "easy",
    "startCash": 1840,
    "aiCash": 1380,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 10,
    "name": "Pinehill",
    "seed": 774553834,
    "difficulty": "easy",
    "startCash": 1800,
    "aiCash": 1400,
    "turnLimit": 360,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Tutorial city"
  },
  {
    "id": 11,
    "name": "Brookfield",
    "seed": 3428989595,
    "difficulty": "easy",
    "startCash": 1690,
    "aiCash": 1315,
    "turnLimit": 340,
    "potStart": 50,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 12,
    "name": "Ashford",
    "seed": 1788458060,
    "difficulty": "easy",
    "startCash": 1680,
    "aiCash": 1330,
    "turnLimit": 340,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 13,
    "name": "Elmwood",
    "seed": 147926525,
    "difficulty": "easy",
    "startCash": 1670,
    "aiCash": 1345,
    "turnLimit": 340,
    "potStart": 25,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 14,
    "name": "Fairhaven",
    "seed": 2802362286,
    "difficulty": "easy",
    "startCash": 1660,
    "aiCash": 1360,
    "turnLimit": 340,
    "potStart": 50,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 15,
    "name": "Glenbrook",
    "seed": 1161830751,
    "difficulty": "easy",
    "startCash": 1650,
    "aiCash": 1375,
    "turnLimit": 340,
    "potStart": 0,
    "objective": {
      "type": "networth",
      "value": 2400,
      "text": "Reach net worth $2400"
    },
    "note": "Starter district"
  },
  {
    "id": 16,
    "name": "Hillcrest",
    "seed": 3816266512,
    "difficulty": "easy",
    "startCash": 1640,
    "aiCash": 1390,
    "turnLimit": 340,
    "potStart": 25,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 17,
    "name": "Ironwood",
    "seed": 2175734977,
    "difficulty": "easy",
    "startCash": 1630,
    "aiCash": 1405,
    "turnLimit": 340,
    "potStart": 50,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 18,
    "name": "Juniper",
    "seed": 535203442,
    "difficulty": "easy",
    "startCash": 1620,
    "aiCash": 1420,
    "turnLimit": 340,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 19,
    "name": "Kingsport",
    "seed": 3189639203,
    "difficulty": "normal",
    "startCash": 1610,
    "aiCash": 1435,
    "turnLimit": 340,
    "potStart": 25,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 20,
    "name": "Larkspur",
    "seed": 1549107668,
    "difficulty": "normal",
    "startCash": 1600,
    "aiCash": 1450,
    "turnLimit": 340,
    "potStart": 50,
    "objective": {
      "type": "networth",
      "value": 2600,
      "text": "Reach net worth $2600"
    },
    "note": "Starter district"
  },
  {
    "id": 21,
    "name": "Milltown",
    "seed": 4203543429,
    "difficulty": "normal",
    "startCash": 1590,
    "aiCash": 1465,
    "turnLimit": 340,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 22,
    "name": "Northgate",
    "seed": 2563011894,
    "difficulty": "normal",
    "startCash": 1580,
    "aiCash": 1480,
    "turnLimit": 340,
    "potStart": 25,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 23,
    "name": "Orchard",
    "seed": 922480359,
    "difficulty": "normal",
    "startCash": 1570,
    "aiCash": 1495,
    "turnLimit": 340,
    "potStart": 50,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 24,
    "name": "Parkview",
    "seed": 3576916120,
    "difficulty": "normal",
    "startCash": 1560,
    "aiCash": 1510,
    "turnLimit": 340,
    "potStart": 0,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Starter district"
  },
  {
    "id": 25,
    "name": "Quarryside",
    "seed": 1936384585,
    "difficulty": "normal",
    "startCash": 1550,
    "aiCash": 1525,
    "turnLimit": 340,
    "potStart": 25,
    "objective": {
      "type": "networth",
      "value": 2800,
      "text": "Reach net worth $2800"
    },
    "note": "Starter district"
  },
  {
    "id": 26,
    "name": "Redwood",
    "seed": 295853050,
    "difficulty": "normal",
    "startCash": 1592,
    "aiCash": 1410,
    "turnLimit": 320,
    "potStart": 50,
    "objective": {
      "type": "cash",
      "value": 2030,
      "text": "Reach cash $2030"
    },
    "note": "Growing city"
  },
  {
    "id": 27,
    "name": "Silverton",
    "seed": 2950288811,
    "difficulty": "normal",
    "startCash": 1584,
    "aiCash": 1420,
    "turnLimit": 320,
    "potStart": 75,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Growing city"
  },
  {
    "id": 28,
    "name": "Timberline",
    "seed": 1309757276,
    "difficulty": "normal",
    "startCash": 1576,
    "aiCash": 1430,
    "turnLimit": 320,
    "potStart": 0,
    "objective": {
      "type": "properties",
      "value": 4,
      "text": "Own 4 properties"
    },
    "note": "Growing city"
  },
  {
    "id": 29,
    "name": "Unionville",
    "seed": 3964193037,
    "difficulty": "normal",
    "startCash": 1568,
    "aiCash": 1440,
    "turnLimit": 320,
    "potStart": 25,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Growing city"
  },
  {
    "id": 30,
    "name": "Valebrook",
    "seed": 2323661502,
    "difficulty": "normal",
    "startCash": 1560,
    "aiCash": 1450,
    "turnLimit": 320,
    "potStart": 50,
    "objective": {
      "type": "cash",
      "value": 2150,
      "text": "Reach cash $2150"
    },
    "note": "Growing city"
  },
  {
    "id": 31,
    "name": "Westhaven",
    "seed": 683129967,
    "difficulty": "normal",
    "startCash": 1552,
    "aiCash": 1460,
    "turnLimit": 320,
    "potStart": 75,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Growing city"
  },
  {
    "id": 32,
    "name": "Yewdale",
    "seed": 3337565728,
    "difficulty": "normal",
    "startCash": 1544,
    "aiCash": 1470,
    "turnLimit": 320,
    "potStart": 0,
    "objective": {
      "type": "properties",
      "value": 5,
      "text": "Own 5 properties"
    },
    "note": "Growing city"
  },
  {
    "id": 33,
    "name": "Zephyrtown",
    "seed": 1697034193,
    "difficulty": "normal",
    "startCash": 1536,
    "aiCash": 1480,
    "turnLimit": 320,
    "potStart": 25,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Growing city"
  },
  {
    "id": 34,
    "name": "Amberfield",
    "seed": 56502658,
    "difficulty": "normal",
    "startCash": 1528,
    "aiCash": 1490,
    "turnLimit": 320,
    "potStart": 50,
    "objective": {
      "type": "cash",
      "value": 2270,
      "text": "Reach cash $2270"
    },
    "note": "Growing city"
  },
  {
    "id": 35,
    "name": "Bayshore",
    "seed": 2710938419,
    "difficulty": "normal",
    "startCash": 1520,
    "aiCash": 1500,
    "turnLimit": 320,
    "potStart": 75,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Growing city"
  },
  {
    "id": 36,
    "name": "Clearwater",
    "seed": 1070406884,
    "difficulty": "normal",
    "startCash": 1512,
    "aiCash": 1510,
    "turnLimit": 320,
    "potStart": 0,
    "objective": {
      "type": "properties",
      "value": 6,
      "text": "Own 6 properties"
    },
    "note": "Growing city"
  },
  {
    "id": 37,
    "name": "Driftwood",
    "seed": 3724842645,
    "difficulty": "normal",
    "startCash": 1504,
    "aiCash": 1520,
    "turnLimit": 320,
    "potStart": 25,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Growing city"
  },
  {
    "id": 38,
    "name": "Eastpoint",
    "seed": 2084311110,
    "difficulty": "normal",
    "startCash": 1496,
    "aiCash": 1530,
    "turnLimit": 320,
    "potStart": 50,
    "objective": {
      "type": "cash",
      "value": 2390,
      "text": "Reach cash $2390"
    },
    "note": "Growing city"
  },
  {
    "id": 39,
    "name": "Foxrun",
    "seed": 443779575,
    "difficulty": "normal",
    "startCash": 1488,
    "aiCash": 1540,
    "turnLimit": 320,
    "potStart": 75,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Growing city"
  },
  {
    "id": 40,
    "name": "Goldcrest",
    "seed": 3098215336,
    "difficulty": "normal",
    "startCash": 1480,
    "aiCash": 1550,
    "turnLimit": 320,
    "potStart": 0,
    "objective": {
      "type": "properties",
      "value": 7,
      "text": "Own 7 properties"
    },
    "note": "Growing city"
  },
  {
    "id": 41,
    "name": "Highmeadow",
    "seed": 1457683801,
    "difficulty": "normal",
    "startCash": 1494,
    "aiCash": 1458,
    "turnLimit": 300,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 42,
    "name": "Ivybridge",
    "seed": 4112119562,
    "difficulty": "normal",
    "startCash": 1488,
    "aiCash": 1466,
    "turnLimit": 300,
    "potStart": 50,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 43,
    "name": "Jadebay",
    "seed": 2471588027,
    "difficulty": "normal",
    "startCash": 1482,
    "aiCash": 1474,
    "turnLimit": 300,
    "potStart": 75,
    "objective": {
      "type": "bankrupt",
      "value": 1,
      "text": "Bankrupt 1 rival"
    },
    "note": "Competitive market"
  },
  {
    "id": 44,
    "name": "Kestrel",
    "seed": 831056492,
    "difficulty": "normal",
    "startCash": 1476,
    "aiCash": 1482,
    "turnLimit": 300,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 45,
    "name": "Lighthouse",
    "seed": 3485492253,
    "difficulty": "normal",
    "startCash": 1470,
    "aiCash": 1490,
    "turnLimit": 300,
    "potStart": 50,
    "objective": {
      "type": "networth",
      "value": 2975,
      "text": "Reach net worth $2975"
    },
    "note": "Competitive market"
  },
  {
    "id": 46,
    "name": "Moonridge",
    "seed": 1844960718,
    "difficulty": "normal",
    "startCash": 1464,
    "aiCash": 1498,
    "turnLimit": 300,
    "potStart": 75,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 47,
    "name": "Newcrest",
    "seed": 204429183,
    "difficulty": "normal",
    "startCash": 1458,
    "aiCash": 1506,
    "turnLimit": 300,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 48,
    "name": "Oakhaven",
    "seed": 2858864944,
    "difficulty": "normal",
    "startCash": 1452,
    "aiCash": 1514,
    "turnLimit": 300,
    "potStart": 50,
    "objective": {
      "type": "bankrupt",
      "value": 1,
      "text": "Bankrupt 1 rival"
    },
    "note": "Competitive market"
  },
  {
    "id": 49,
    "name": "Prairie",
    "seed": 1218333409,
    "difficulty": "normal",
    "startCash": 1446,
    "aiCash": 1522,
    "turnLimit": 300,
    "potStart": 75,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 50,
    "name": "Quartzhill",
    "seed": 3872769170,
    "difficulty": "normal",
    "startCash": 1440,
    "aiCash": 1530,
    "turnLimit": 300,
    "potStart": 100,
    "objective": {
      "type": "networth",
      "value": 3150,
      "text": "Reach net worth $3150"
    },
    "note": "Competitive market"
  },
  {
    "id": 51,
    "name": "Rosegate",
    "seed": 2232237635,
    "difficulty": "hard",
    "startCash": 1434,
    "aiCash": 1538,
    "turnLimit": 300,
    "potStart": 50,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 52,
    "name": "Seabreeze",
    "seed": 591706100,
    "difficulty": "hard",
    "startCash": 1428,
    "aiCash": 1546,
    "turnLimit": 300,
    "potStart": 75,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 53,
    "name": "Starfall",
    "seed": 3246141861,
    "difficulty": "hard",
    "startCash": 1422,
    "aiCash": 1554,
    "turnLimit": 300,
    "potStart": 100,
    "objective": {
      "type": "bankrupt",
      "value": 1,
      "text": "Bankrupt 1 rival"
    },
    "note": "Competitive market"
  },
  {
    "id": 54,
    "name": "Thornbury",
    "seed": 1605610326,
    "difficulty": "hard",
    "startCash": 1416,
    "aiCash": 1562,
    "turnLimit": 300,
    "potStart": 50,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 55,
    "name": "Uptown",
    "seed": 4260046087,
    "difficulty": "hard",
    "startCash": 1410,
    "aiCash": 1570,
    "turnLimit": 300,
    "potStart": 75,
    "objective": {
      "type": "networth",
      "value": 3325,
      "text": "Reach net worth $3325"
    },
    "note": "Competitive market"
  },
  {
    "id": 56,
    "name": "Vineyard",
    "seed": 2619514552,
    "difficulty": "hard",
    "startCash": 1404,
    "aiCash": 1578,
    "turnLimit": 300,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 57,
    "name": "Windmere",
    "seed": 978983017,
    "difficulty": "hard",
    "startCash": 1398,
    "aiCash": 1586,
    "turnLimit": 300,
    "potStart": 50,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 58,
    "name": "Ashvale",
    "seed": 3633418778,
    "difficulty": "hard",
    "startCash": 1392,
    "aiCash": 1594,
    "turnLimit": 300,
    "potStart": 75,
    "objective": {
      "type": "bankrupt",
      "value": 1,
      "text": "Bankrupt 1 rival"
    },
    "note": "Competitive market"
  },
  {
    "id": 59,
    "name": "Blueford",
    "seed": 1992887243,
    "difficulty": "hard",
    "startCash": 1386,
    "aiCash": 1602,
    "turnLimit": 300,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Competitive market"
  },
  {
    "id": 60,
    "name": "Copperhill",
    "seed": 352355708,
    "difficulty": "hard",
    "startCash": 1380,
    "aiCash": 1610,
    "turnLimit": 300,
    "potStart": 50,
    "objective": {
      "type": "networth",
      "value": 3500,
      "text": "Reach net worth $3500"
    },
    "note": "Competitive market"
  },
  {
    "id": 61,
    "name": "Dawnport",
    "seed": 3006791469,
    "difficulty": "hard",
    "startCash": 1445,
    "aiCash": 1506,
    "turnLimit": 280,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 62,
    "name": "Evergreen",
    "seed": 1366259934,
    "difficulty": "hard",
    "startCash": 1440,
    "aiCash": 1512,
    "turnLimit": 280,
    "potStart": 125,
    "objective": {
      "type": "cash",
      "value": 2650,
      "text": "Reach cash $2650"
    },
    "note": "Hard district"
  },
  {
    "id": 63,
    "name": "Frostfield",
    "seed": 4020695695,
    "difficulty": "hard",
    "startCash": 1435,
    "aiCash": 1518,
    "turnLimit": 280,
    "potStart": 150,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 64,
    "name": "Granite",
    "seed": 2380164160,
    "difficulty": "hard",
    "startCash": 1430,
    "aiCash": 1524,
    "turnLimit": 280,
    "potStart": 75,
    "objective": {
      "type": "properties",
      "value": 6,
      "text": "Own 6 properties"
    },
    "note": "Hard district"
  },
  {
    "id": 65,
    "name": "Havencrest",
    "seed": 739632625,
    "difficulty": "hard",
    "startCash": 1425,
    "aiCash": 1530,
    "turnLimit": 280,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 66,
    "name": "Ivorybay",
    "seed": 3394068386,
    "difficulty": "hard",
    "startCash": 1420,
    "aiCash": 1536,
    "turnLimit": 280,
    "potStart": 125,
    "objective": {
      "type": "cash",
      "value": 2750,
      "text": "Reach cash $2750"
    },
    "note": "Hard district"
  },
  {
    "id": 67,
    "name": "Jasper",
    "seed": 1753536851,
    "difficulty": "hard",
    "startCash": 1415,
    "aiCash": 1542,
    "turnLimit": 280,
    "potStart": 150,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 68,
    "name": "Kindlewood",
    "seed": 113005316,
    "difficulty": "hard",
    "startCash": 1410,
    "aiCash": 1548,
    "turnLimit": 280,
    "potStart": 75,
    "objective": {
      "type": "properties",
      "value": 6,
      "text": "Own 6 properties"
    },
    "note": "Hard district"
  },
  {
    "id": 69,
    "name": "Liongate",
    "seed": 2767441077,
    "difficulty": "hard",
    "startCash": 1405,
    "aiCash": 1554,
    "turnLimit": 280,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 70,
    "name": "Mistwood",
    "seed": 1126909542,
    "difficulty": "hard",
    "startCash": 1400,
    "aiCash": 1560,
    "turnLimit": 280,
    "potStart": 125,
    "objective": {
      "type": "cash",
      "value": 2850,
      "text": "Reach cash $2850"
    },
    "note": "Hard district"
  },
  {
    "id": 71,
    "name": "Nobleton",
    "seed": 3781345303,
    "difficulty": "hard",
    "startCash": 1395,
    "aiCash": 1566,
    "turnLimit": 280,
    "potStart": 150,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 72,
    "name": "Opalcrest",
    "seed": 2140813768,
    "difficulty": "hard",
    "startCash": 1390,
    "aiCash": 1572,
    "turnLimit": 280,
    "potStart": 75,
    "objective": {
      "type": "properties",
      "value": 7,
      "text": "Own 7 properties"
    },
    "note": "Hard district"
  },
  {
    "id": 73,
    "name": "Pebblebeach",
    "seed": 500282233,
    "difficulty": "hard",
    "startCash": 1385,
    "aiCash": 1578,
    "turnLimit": 280,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 74,
    "name": "Quickwater",
    "seed": 3154717994,
    "difficulty": "hard",
    "startCash": 1380,
    "aiCash": 1584,
    "turnLimit": 280,
    "potStart": 125,
    "objective": {
      "type": "cash",
      "value": 2950,
      "text": "Reach cash $2950"
    },
    "note": "Hard district"
  },
  {
    "id": 75,
    "name": "Ravenwood",
    "seed": 1514186459,
    "difficulty": "hard",
    "startCash": 1375,
    "aiCash": 1590,
    "turnLimit": 280,
    "potStart": 150,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 76,
    "name": "Saffron",
    "seed": 4168622220,
    "difficulty": "hard",
    "startCash": 1370,
    "aiCash": 1596,
    "turnLimit": 280,
    "potStart": 75,
    "objective": {
      "type": "properties",
      "value": 7,
      "text": "Own 7 properties"
    },
    "note": "Hard district"
  },
  {
    "id": 77,
    "name": "Tidewater",
    "seed": 2528090685,
    "difficulty": "hard",
    "startCash": 1365,
    "aiCash": 1602,
    "turnLimit": 280,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 78,
    "name": "Umberfield",
    "seed": 887559150,
    "difficulty": "hard",
    "startCash": 1360,
    "aiCash": 1608,
    "turnLimit": 280,
    "potStart": 125,
    "objective": {
      "type": "cash",
      "value": 3050,
      "text": "Reach cash $3050"
    },
    "note": "Hard district"
  },
  {
    "id": 79,
    "name": "Verdant",
    "seed": 3541994911,
    "difficulty": "hard",
    "startCash": 1355,
    "aiCash": 1614,
    "turnLimit": 280,
    "potStart": 150,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Hard district"
  },
  {
    "id": 80,
    "name": "Whitestone",
    "seed": 1901463376,
    "difficulty": "hard",
    "startCash": 1350,
    "aiCash": 1620,
    "turnLimit": 280,
    "potStart": 75,
    "objective": {
      "type": "properties",
      "value": 8,
      "text": "Own 8 properties"
    },
    "note": "Hard district"
  },
  {
    "id": 81,
    "name": "Xenon",
    "seed": 260931841,
    "difficulty": "hard",
    "startCash": 1392,
    "aiCash": 1560,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "networth",
      "value": 3230,
      "text": "Reach net worth $3230"
    },
    "note": "Elite city"
  },
  {
    "id": 82,
    "name": "Yarrow",
    "seed": 2915367602,
    "difficulty": "hard",
    "startCash": 1384,
    "aiCash": 1570,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 83,
    "name": "Zincport",
    "seed": 1274836067,
    "difficulty": "hard",
    "startCash": 1376,
    "aiCash": 1580,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 84,
    "name": "Arbor",
    "seed": 3929271828,
    "difficulty": "hard",
    "startCash": 1368,
    "aiCash": 1590,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "networth",
      "value": 3320,
      "text": "Reach net worth $3320"
    },
    "note": "Elite city"
  },
  {
    "id": 85,
    "name": "Bramble",
    "seed": 2288740293,
    "difficulty": "hard",
    "startCash": 1360,
    "aiCash": 1600,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 86,
    "name": "Cobalt",
    "seed": 648208758,
    "difficulty": "hard",
    "startCash": 1352,
    "aiCash": 1610,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 87,
    "name": "Dunewalk",
    "seed": 3302644519,
    "difficulty": "hard",
    "startCash": 1344,
    "aiCash": 1620,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "networth",
      "value": 3410,
      "text": "Reach net worth $3410"
    },
    "note": "Elite city"
  },
  {
    "id": 88,
    "name": "Ember",
    "seed": 1662112984,
    "difficulty": "hard",
    "startCash": 1336,
    "aiCash": 1630,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 89,
    "name": "Fernwick",
    "seed": 21581449,
    "difficulty": "hard",
    "startCash": 1328,
    "aiCash": 1640,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 90,
    "name": "Garnet",
    "seed": 2676017210,
    "difficulty": "hard",
    "startCash": 1320,
    "aiCash": 1650,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "networth",
      "value": 3500,
      "text": "Reach net worth $3500"
    },
    "note": "Elite city"
  },
  {
    "id": 91,
    "name": "Hazel",
    "seed": 1035485675,
    "difficulty": "hard",
    "startCash": 1312,
    "aiCash": 1660,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 92,
    "name": "Indigo",
    "seed": 3689921436,
    "difficulty": "hard",
    "startCash": 1304,
    "aiCash": 1670,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 93,
    "name": "Junco",
    "seed": 2049389901,
    "difficulty": "hard",
    "startCash": 1296,
    "aiCash": 1680,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "networth",
      "value": 3590,
      "text": "Reach net worth $3590"
    },
    "note": "Elite city"
  },
  {
    "id": 94,
    "name": "Keystone",
    "seed": 408858366,
    "difficulty": "hard",
    "startCash": 1288,
    "aiCash": 1690,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 95,
    "name": "Lotus",
    "seed": 3063294127,
    "difficulty": "hard",
    "startCash": 1280,
    "aiCash": 1700,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 96,
    "name": "Marble",
    "seed": 1422762592,
    "difficulty": "hard",
    "startCash": 1272,
    "aiCash": 1710,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "networth",
      "value": 3680,
      "text": "Reach net worth $3680"
    },
    "note": "Elite city"
  },
  {
    "id": 97,
    "name": "Nimbus",
    "seed": 4077198353,
    "difficulty": "hard",
    "startCash": 1264,
    "aiCash": 1720,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 98,
    "name": "Onyxgate",
    "seed": 2436666818,
    "difficulty": "hard",
    "startCash": 1256,
    "aiCash": 1730,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "win",
      "text": "Bankrupt all rivals"
    },
    "note": "Elite city"
  },
  {
    "id": 99,
    "name": "Poppyhill",
    "seed": 796135283,
    "difficulty": "hard",
    "startCash": 1248,
    "aiCash": 1740,
    "turnLimit": 260,
    "potStart": 100,
    "objective": {
      "type": "networth",
      "value": 3770,
      "text": "Reach net worth $3770"
    },
    "note": "Elite city"
  },
  {
    "id": 100,
    "name": "Quartzbay",
    "seed": 3450571044,
    "difficulty": "hard",
    "startCash": 1200,
    "aiCash": 1700,
    "turnLimit": 300,
    "potStart": 150,
    "objective": {
      "type": "win",
      "text": "Win the grand finale"
    },
    "note": "Grand finale"
  }
];

export function levelSeed(n: number): number {
  const levelNum = Math.max(1, Math.floor(n));
  if (levelNum <= CAMPAIGN_LEVELS) return (LEGACY_LEVELS[levelNum - 1]?.seed ?? 1) >>> 0;
  return (Math.imul((levelNum - CAMPAIGN_LEVELS) >>> 0, 2246822519) ^ 0x9e3779b1) >>> 0;
}

const CITY_A = [
  "Neo", "Grand", "Port", "Metro", "Royal", "Upper", "Lower", "Silver",
  "Golden", "Crystal", "Shadow", "Sunny", "Iron", "Emerald", "Nova", "Azure",
];
const CITY_B = [
  "Harbor", "Heights", "District", "Crossing", "Valley", "Market", "Crown", "Plaza",
  "Hills", "Bay", "Gardens", "Row", "Point", "Square", "Park", "Terminal",
];

export function endlessCityName(n: number): string {
  const k = Math.max(1, Math.floor(n) - CAMPAIGN_LEVELS);
  const a = CITY_A[(k - 1) % CITY_A.length] ?? "Neo";
  const b = CITY_B[Math.floor((k - 1) / CITY_A.length) % CITY_B.length] ?? "Harbor";
  return `${a} ${b} ${k}`;
}

/** Level 101+ endless generator, ported 1:1 from the legacy generateEndlessLevel(). */
export function generateEndlessLevel(n: number): MonopolyLevel {
  const levelNum = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(n));
  const k = levelNum - CAMPAIGN_LEVELS;
  const difficulty: Difficulty = k <= 20 ? "normal" : "hard";
  const startCash = Math.max(1050, 1500 - Math.floor(k * 6));
  const aiCash = Math.min(1900, 1500 + Math.floor(k * 8));
  const turnLimit = Math.max(220, 320 - Math.floor(k * 2));
  const potStart = Math.min(200, 75 + (k % 6) * 25);
  const cycle = (k - 1) % 5;
  let objective: Objective;
  if (cycle === 0) objective = { type: "win", text: "Bankrupt all rivals" };
  else if (cycle === 1) {
    const value = 2600 + Math.floor(k * 25);
    objective = { type: "networth", value, text: `Reach net worth $${value}` };
  } else if (cycle === 2) {
    const value = Math.min(12, 5 + Math.floor(k / 10));
    objective = { type: "properties", value, text: `Own ${value} properties` };
  } else if (cycle === 3) {
    const value = 2400 + Math.floor(k * 20);
    objective = { type: "cash", value, text: `Reach cash $${value}` };
  } else {
    const value = k % 10 === 0 ? 2 : 1;
    objective = {
      type: "bankrupt",
      value,
      text: `Bankrupt ${value} rival${value === 1 ? "" : "s"}`,
    };
  }
  return {
    name: endlessCityName(levelNum),
    seed: levelSeed(levelNum),
    difficulty,
    startCash,
    aiCash,
    turnLimit,
    potStart,
    objective,
    note: "Endless generated city",
    endless: true,
  };
}

function toLevel(entry: LegacyLevel): MonopolyLevel {
  return {
    name: entry.name,
    seed: entry.seed >>> 0,
    difficulty: isDifficulty(entry.difficulty) ? entry.difficulty : "normal",
    startCash: entry.startCash,
    aiCash: entry.aiCash,
    turnLimit: entry.turnLimit,
    potStart: entry.potStart,
    objective: { ...entry.objective },
    note: entry.note,
  };
}

function envelopeDifficulty(index: number): number {
  return Math.min(10, Math.max(1, 1 + Math.floor((index - 1) / 10)));
}

export const monopolyCampaign: LevelCampaign<MonopolyLevel> = {
  gameId: "monopoly",
  levels: staticLevels("monopoly", LEGACY_LEVELS.map(toLevel), {
    difficulty: envelopeDifficulty,
  }),
  generate(index) {
    return {
      id: `monopoly-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): MonopolyLevel {
  return getLevel(monopolyCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `E${index - CAMPAIGN_LEVELS}` : `${index}/${CAMPAIGN_LEVELS}`;
}

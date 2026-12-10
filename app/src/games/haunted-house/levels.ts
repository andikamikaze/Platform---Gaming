/*
 * Campaign data for haunted-house. Levels 1-100 are the handcrafted level
 * table from Gaming/haunted-house.js; 101+ is the legacy endless generator,
 * seeded by the level index so a level is identical on every run.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import type { HauntedLevelDef } from "./logic";

export const CAMPAIGN_LEVELS = 100;
export const ENDLESS_BASE = CAMPAIGN_LEVELS + 1;

/* Ported verbatim from Gaming/haunted-house.js (100 handcrafted houses). */
export const LEGACY_LEVELS: HauntedLevelDef[] = [
  {
    "id": 1,
    "name": "Foyer Whispers",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 107919,
    "time": 259,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.279
    },
    "lamps": {
      "startLitChance": 0.219
    },
    "ghost": {
      "hunt": 89,
      "roam": 55,
      "flee": 170,
      "dorm": 5.5,
      "chaseP": 0.58,
      "repathHunt": [
        0.7,
        0.42
      ],
      "repathRoam": [
        1.1,
        0.55
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 2,
    "name": "Dusty Hall",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 115838,
    "time": 258,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.278
    },
    "lamps": {
      "startLitChance": 0.218
    },
    "ghost": {
      "hunt": 89,
      "roam": 55,
      "flee": 169,
      "dorm": 5.4,
      "chaseP": 0.58,
      "repathHunt": [
        0.69,
        0.41
      ],
      "repathRoam": [
        1.09,
        0.55
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 3,
    "name": "Creaking Stairs",
    "objective": "Escape the house with the full code.",
    "seed": 123757,
    "time": 257,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.276
    },
    "lamps": {
      "startLitChance": 0.217
    },
    "ghost": {
      "hunt": 90,
      "roam": 56,
      "flee": 169,
      "dorm": 5.4,
      "chaseP": 0.59,
      "repathHunt": [
        0.69,
        0.41
      ],
      "repathRoam": [
        1.09,
        0.55
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 4,
    "name": "Flicker",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 131676,
    "time": 256,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.275
    },
    "lamps": {
      "startLitChance": 0.216
    },
    "ghost": {
      "hunt": 90,
      "roam": 56,
      "flee": 169,
      "dorm": 5.4,
      "chaseP": 0.59,
      "repathHunt": [
        0.69,
        0.41
      ],
      "repathRoam": [
        1.08,
        0.54
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 5,
    "name": "Cold Draft",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 139595,
    "time": 256,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.274
    },
    "lamps": {
      "startLitChance": 0.215
    },
    "ghost": {
      "hunt": 91,
      "roam": 56,
      "flee": 168,
      "dorm": 5.3,
      "chaseP": 0.59,
      "repathHunt": [
        0.68,
        0.41
      ],
      "repathRoam": [
        1.08,
        0.54
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 6,
    "name": "Locked Memory",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 147514,
    "time": 255,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.273
    },
    "lamps": {
      "startLitChance": 0.214
    },
    "ghost": {
      "hunt": 91,
      "roam": 56,
      "flee": 168,
      "dorm": 5.3,
      "chaseP": 0.59,
      "repathHunt": [
        0.68,
        0.41
      ],
      "repathRoam": [
        1.08,
        0.54
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 7,
    "name": "Pale Portrait",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 155433,
    "time": 254,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.272
    },
    "lamps": {
      "startLitChance": 0.213
    },
    "ghost": {
      "hunt": 92,
      "roam": 57,
      "flee": 168,
      "dorm": 5.3,
      "chaseP": 0.6,
      "repathHunt": [
        0.68,
        0.41
      ],
      "repathRoam": [
        1.07,
        0.54
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 8,
    "name": "Shuttered Room",
    "objective": "Escape the house with the full code.",
    "seed": 163352,
    "time": 253,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.27
    },
    "lamps": {
      "startLitChance": 0.212
    },
    "ghost": {
      "hunt": 92,
      "roam": 57,
      "flee": 167,
      "dorm": 5.2,
      "chaseP": 0.6,
      "repathHunt": [
        0.68,
        0.41
      ],
      "repathRoam": [
        1.07,
        0.54
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 9,
    "name": "Echoes",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 171271,
    "time": 252,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.269
    },
    "lamps": {
      "startLitChance": 0.211
    },
    "ghost": {
      "hunt": 93,
      "roam": 57,
      "flee": 167,
      "dorm": 5.2,
      "chaseP": 0.6,
      "repathHunt": [
        0.67,
        0.4
      ],
      "repathRoam": [
        1.06,
        0.53
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 10,
    "name": "First Escape",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 179190,
    "time": 251,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.268
    },
    "lamps": {
      "startLitChance": 0.21
    },
    "ghost": {
      "hunt": 94,
      "roam": 57,
      "flee": 167,
      "dorm": 5.2,
      "chaseP": 0.6,
      "repathHunt": [
        0.67,
        0.4
      ],
      "repathRoam": [
        1.06,
        0.53
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 11,
    "name": "Shadow Pantry",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 187109,
    "time": 250,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.267
    },
    "lamps": {
      "startLitChance": 0.209
    },
    "ghost": {
      "hunt": 94,
      "roam": 57,
      "flee": 166,
      "dorm": 5.1,
      "chaseP": 0.6,
      "repathHunt": [
        0.67,
        0.4
      ],
      "repathRoam": [
        1.06,
        0.53
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 12,
    "name": "Broken Clock",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 195028,
    "time": 249,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.266
    },
    "lamps": {
      "startLitChance": 0.208
    },
    "ghost": {
      "hunt": 95,
      "roam": 58,
      "flee": 166,
      "dorm": 5.1,
      "chaseP": 0.61,
      "repathHunt": [
        0.66,
        0.4
      ],
      "repathRoam": [
        1.05,
        0.53
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 13,
    "name": "Red Nursery",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 202947,
    "time": 248,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.264
    },
    "lamps": {
      "startLitChance": 0.207
    },
    "ghost": {
      "hunt": 95,
      "roam": 58,
      "flee": 165,
      "dorm": 5,
      "chaseP": 0.61,
      "repathHunt": [
        0.66,
        0.4
      ],
      "repathRoam": [
        1.05,
        0.53
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 14,
    "name": "Attic Rats",
    "objective": "Escape the house with the full code.",
    "seed": 210866,
    "time": 247,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.263
    },
    "lamps": {
      "startLitChance": 0.206
    },
    "ghost": {
      "hunt": 96,
      "roam": 58,
      "flee": 165,
      "dorm": 5,
      "chaseP": 0.61,
      "repathHunt": [
        0.66,
        0.4
      ],
      "repathRoam": [
        1.04,
        0.52
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 15,
    "name": "Soot Cellar",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 218785,
    "time": 247,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.262
    },
    "lamps": {
      "startLitChance": 0.205
    },
    "ghost": {
      "hunt": 96,
      "roam": 58,
      "flee": 165,
      "dorm": 5,
      "chaseP": 0.61,
      "repathHunt": [
        0.65,
        0.39
      ],
      "repathRoam": [
        1.04,
        0.52
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 16,
    "name": "Mirror Hall",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 226704,
    "time": 246,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.261
    },
    "lamps": {
      "startLitChance": 0.204
    },
    "ghost": {
      "hunt": 97,
      "roam": 59,
      "flee": 164,
      "dorm": 4.9,
      "chaseP": 0.62,
      "repathHunt": [
        0.65,
        0.39
      ],
      "repathRoam": [
        1.04,
        0.52
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 17,
    "name": "Hidden Latch",
    "objective": "Escape the house with the full code.",
    "seed": 234623,
    "time": 245,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.26
    },
    "lamps": {
      "startLitChance": 0.203
    },
    "ghost": {
      "hunt": 97,
      "roam": 59,
      "flee": 164,
      "dorm": 4.9,
      "chaseP": 0.62,
      "repathHunt": [
        0.65,
        0.39
      ],
      "repathRoam": [
        1.03,
        0.52
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 18,
    "name": "Whispering Pipes",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 242542,
    "time": 244,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.258
    },
    "lamps": {
      "startLitChance": 0.202
    },
    "ghost": {
      "hunt": 98,
      "roam": 59,
      "flee": 164,
      "dorm": 4.9,
      "chaseP": 0.62,
      "repathHunt": [
        0.65,
        0.39
      ],
      "repathRoam": [
        1.03,
        0.52
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 19,
    "name": "Dim Study",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 250461,
    "time": 243,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.257
    },
    "lamps": {
      "startLitChance": 0.201
    },
    "ghost": {
      "hunt": 98,
      "roam": 59,
      "flee": 163,
      "dorm": 4.8,
      "chaseP": 0.62,
      "repathHunt": [
        0.64,
        0.38
      ],
      "repathRoam": [
        1.02,
        0.51
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 20,
    "name": "Night Watch",
    "objective": "Escape the house with the full code.",
    "seed": 258380,
    "time": 242,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.256
    },
    "lamps": {
      "startLitChance": 0.2
    },
    "ghost": {
      "hunt": 99,
      "roam": 59,
      "flee": 163,
      "dorm": 4.8,
      "chaseP": 0.62,
      "repathHunt": [
        0.64,
        0.38
      ],
      "repathRoam": [
        1.02,
        0.51
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 3,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 21,
    "name": "Iron Gate",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 266299,
    "time": 241,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.255
    },
    "lamps": {
      "startLitChance": 0.199
    },
    "ghost": {
      "hunt": 100,
      "roam": 60,
      "flee": 163,
      "dorm": 4.8,
      "chaseP": 0.63,
      "repathHunt": [
        0.64,
        0.38
      ],
      "repathRoam": [
        1.02,
        0.51
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 22,
    "name": "Candle Row",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 274218,
    "time": 240,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.254
    },
    "lamps": {
      "startLitChance": 0.198
    },
    "ghost": {
      "hunt": 100,
      "roam": 60,
      "flee": 162,
      "dorm": 4.7,
      "chaseP": 0.63,
      "repathHunt": [
        0.63,
        0.38
      ],
      "repathRoam": [
        1.01,
        0.51
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 23,
    "name": "Fog Parlor",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 282137,
    "time": 239,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.252
    },
    "lamps": {
      "startLitChance": 0.197
    },
    "ghost": {
      "hunt": 101,
      "roam": 60,
      "flee": 162,
      "dorm": 4.7,
      "chaseP": 0.63,
      "repathHunt": [
        0.63,
        0.38
      ],
      "repathRoam": [
        1.01,
        0.51
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 24,
    "name": "Silent Library",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 290056,
    "time": 238,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.251
    },
    "lamps": {
      "startLitChance": 0.196
    },
    "ghost": {
      "hunt": 101,
      "roam": 60,
      "flee": 162,
      "dorm": 4.7,
      "chaseP": 0.63,
      "repathHunt": [
        0.63,
        0.38
      ],
      "repathRoam": [
        1,
        0.5
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 25,
    "name": "Rust Key",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 297975,
    "time": 238,
    "nerves": 3,
    "rooms": {
      "attic": 3,
      "upper": 4,
      "ground": 4,
      "basement": 3
    },
    "doors": {
      "openChance": 0.25
    },
    "lamps": {
      "startLitChance": 0.195
    },
    "ghost": {
      "hunt": 102,
      "roam": 61,
      "flee": 161,
      "dorm": 4.6,
      "chaseP": 0.64,
      "repathHunt": [
        0.63,
        0.38
      ],
      "repathRoam": [
        1,
        0.5
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 26,
    "name": "Bone Corridor",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 305894,
    "time": 237,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.249
    },
    "lamps": {
      "startLitChance": 0.194
    },
    "ghost": {
      "hunt": 102,
      "roam": 61,
      "flee": 161,
      "dorm": 4.6,
      "chaseP": 0.64,
      "repathHunt": [
        0.62,
        0.37
      ],
      "repathRoam": [
        1,
        0.5
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 27,
    "name": "Hollow Steps",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 313813,
    "time": 236,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.248
    },
    "lamps": {
      "startLitChance": 0.193
    },
    "ghost": {
      "hunt": 103,
      "roam": 61,
      "flee": 161,
      "dorm": 4.6,
      "chaseP": 0.64,
      "repathHunt": [
        0.62,
        0.37
      ],
      "repathRoam": [
        0.99,
        0.49
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 28,
    "name": "Grave Kitchen",
    "objective": "Escape the house with the full code.",
    "seed": 321732,
    "time": 235,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.246
    },
    "lamps": {
      "startLitChance": 0.192
    },
    "ghost": {
      "hunt": 103,
      "roam": 61,
      "flee": 160,
      "dorm": 4.5,
      "chaseP": 0.64,
      "repathHunt": [
        0.62,
        0.37
      ],
      "repathRoam": [
        0.99,
        0.49
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 29,
    "name": "Moth Attic",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 329651,
    "time": 234,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.245
    },
    "lamps": {
      "startLitChance": 0.191
    },
    "ghost": {
      "hunt": 104,
      "roam": 61,
      "flee": 160,
      "dorm": 4.5,
      "chaseP": 0.64,
      "repathHunt": [
        0.61,
        0.37
      ],
      "repathRoam": [
        0.98,
        0.49
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 30,
    "name": "Chill Vault",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 337570,
    "time": 233,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.244
    },
    "lamps": {
      "startLitChance": 0.19
    },
    "ghost": {
      "hunt": 105,
      "roam": 62,
      "flee": 160,
      "dorm": 4.5,
      "chaseP": 0.65,
      "repathHunt": [
        0.61,
        0.37
      ],
      "repathRoam": [
        0.98,
        0.49
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 2
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 31,
    "name": "Spider Dining",
    "objective": "Escape the house with the full code.",
    "seed": 345489,
    "time": 232,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.243
    },
    "lamps": {
      "startLitChance": 0.189
    },
    "ghost": {
      "hunt": 105,
      "roam": 62,
      "flee": 159,
      "dorm": 4.4,
      "chaseP": 0.65,
      "repathHunt": [
        0.61,
        0.37
      ],
      "repathRoam": [
        0.98,
        0.49
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 32,
    "name": "Ash Bedroom",
    "objective": "Escape the house with the full code.",
    "seed": 353408,
    "time": 231,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.242
    },
    "lamps": {
      "startLitChance": 0.188
    },
    "ghost": {
      "hunt": 106,
      "roam": 62,
      "flee": 159,
      "dorm": 4.4,
      "chaseP": 0.65,
      "repathHunt": [
        0.6,
        0.36
      ],
      "repathRoam": [
        0.97,
        0.48
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 33,
    "name": "Dread Landing",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 361327,
    "time": 230,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.24
    },
    "lamps": {
      "startLitChance": 0.187
    },
    "ghost": {
      "hunt": 106,
      "roam": 62,
      "flee": 158,
      "dorm": 4.3,
      "chaseP": 0.65,
      "repathHunt": [
        0.6,
        0.36
      ],
      "repathRoam": [
        0.97,
        0.48
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 34,
    "name": "Crooked Door",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 369246,
    "time": 229,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.239
    },
    "lamps": {
      "startLitChance": 0.186
    },
    "ghost": {
      "hunt": 107,
      "roam": 62,
      "flee": 158,
      "dorm": 4.3,
      "chaseP": 0.65,
      "repathHunt": [
        0.6,
        0.36
      ],
      "repathRoam": [
        0.96,
        0.48
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 35,
    "name": "Sighing Walls",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 377165,
    "time": 229,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.238
    },
    "lamps": {
      "startLitChance": 0.185
    },
    "ghost": {
      "hunt": 107,
      "roam": 63,
      "flee": 158,
      "dorm": 4.3,
      "chaseP": 0.66,
      "repathHunt": [
        0.59,
        0.35
      ],
      "repathRoam": [
        0.96,
        0.48
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 36,
    "name": "Gloom Gallery",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 385084,
    "time": 228,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.237
    },
    "lamps": {
      "startLitChance": 0.184
    },
    "ghost": {
      "hunt": 108,
      "roam": 63,
      "flee": 157,
      "dorm": 4.2,
      "chaseP": 0.66,
      "repathHunt": [
        0.59,
        0.35
      ],
      "repathRoam": [
        0.96,
        0.48
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 37,
    "name": "Dead End",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 393003,
    "time": 227,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.236
    },
    "lamps": {
      "startLitChance": 0.183
    },
    "ghost": {
      "hunt": 108,
      "roam": 63,
      "flee": 157,
      "dorm": 4.2,
      "chaseP": 0.66,
      "repathHunt": [
        0.59,
        0.35
      ],
      "repathRoam": [
        0.95,
        0.47
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 38,
    "name": "Wick and Wax",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 400922,
    "time": 226,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.234
    },
    "lamps": {
      "startLitChance": 0.182
    },
    "ghost": {
      "hunt": 109,
      "roam": 63,
      "flee": 157,
      "dorm": 4.2,
      "chaseP": 0.66,
      "repathHunt": [
        0.59,
        0.35
      ],
      "repathRoam": [
        0.95,
        0.47
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 39,
    "name": "Salt Line",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 408841,
    "time": 225,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.233
    },
    "lamps": {
      "startLitChance": 0.181
    },
    "ghost": {
      "hunt": 109,
      "roam": 64,
      "flee": 156,
      "dorm": 4.1,
      "chaseP": 0.67,
      "repathHunt": [
        0.58,
        0.35
      ],
      "repathRoam": [
        0.94,
        0.47
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 40,
    "name": "Black Window",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 416760,
    "time": 224,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.232
    },
    "lamps": {
      "startLitChance": 0.18
    },
    "ghost": {
      "hunt": 110,
      "roam": 64,
      "flee": 156,
      "dorm": 4.1,
      "chaseP": 0.67,
      "repathHunt": [
        0.58,
        0.35
      ],
      "repathRoam": [
        0.94,
        0.47
      ]
    },
    "items": {
      "batteries": 3,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 41,
    "name": "Rattle Chain",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 424679,
    "time": 223,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.231
    },
    "lamps": {
      "startLitChance": 0.179
    },
    "ghost": {
      "hunt": 111,
      "roam": 64,
      "flee": 156,
      "dorm": 4.1,
      "chaseP": 0.67,
      "repathHunt": [
        0.58,
        0.35
      ],
      "repathRoam": [
        0.94,
        0.47
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 42,
    "name": "Storm Cellar",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 432598,
    "time": 222,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.23
    },
    "lamps": {
      "startLitChance": 0.178
    },
    "ghost": {
      "hunt": 111,
      "roam": 64,
      "flee": 155,
      "dorm": 4,
      "chaseP": 0.67,
      "repathHunt": [
        0.57,
        0.34
      ],
      "repathRoam": [
        0.93,
        0.47
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 43,
    "name": "Forgotten Toy",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 440517,
    "time": 221,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.228
    },
    "lamps": {
      "startLitChance": 0.177
    },
    "ghost": {
      "hunt": 112,
      "roam": 64,
      "flee": 155,
      "dorm": 4,
      "chaseP": 0.67,
      "repathHunt": [
        0.57,
        0.34
      ],
      "repathRoam": [
        0.93,
        0.47
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 44,
    "name": "Crimson Hall",
    "objective": "Escape the house with the full code.",
    "seed": 448436,
    "time": 220,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.227
    },
    "lamps": {
      "startLitChance": 0.176
    },
    "ghost": {
      "hunt": 112,
      "roam": 65,
      "flee": 155,
      "dorm": 4,
      "chaseP": 0.68,
      "repathHunt": [
        0.57,
        0.34
      ],
      "repathRoam": [
        0.92,
        0.46
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 45,
    "name": "Deep Hollow",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 456355,
    "time": 220,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.226
    },
    "lamps": {
      "startLitChance": 0.175
    },
    "ghost": {
      "hunt": 113,
      "roam": 65,
      "flee": 154,
      "dorm": 3.9,
      "chaseP": 0.68,
      "repathHunt": [
        0.56,
        0.34
      ],
      "repathRoam": [
        0.92,
        0.46
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 46,
    "name": "Hush Hour",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 464274,
    "time": 219,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.225
    },
    "lamps": {
      "startLitChance": 0.174
    },
    "ghost": {
      "hunt": 113,
      "roam": 65,
      "flee": 154,
      "dorm": 3.9,
      "chaseP": 0.68,
      "repathHunt": [
        0.56,
        0.34
      ],
      "repathRoam": [
        0.92,
        0.46
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 47,
    "name": "Bleak Stair",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 472193,
    "time": 218,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.224
    },
    "lamps": {
      "startLitChance": 0.173
    },
    "ghost": {
      "hunt": 114,
      "roam": 65,
      "flee": 154,
      "dorm": 3.9,
      "chaseP": 0.68,
      "repathHunt": [
        0.56,
        0.34
      ],
      "repathRoam": [
        0.91,
        0.46
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 48,
    "name": "Phantom Cook",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 480112,
    "time": 217,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.222
    },
    "lamps": {
      "startLitChance": 0.172
    },
    "ghost": {
      "hunt": 114,
      "roam": 66,
      "flee": 153,
      "dorm": 3.8,
      "chaseP": 0.69,
      "repathHunt": [
        0.56,
        0.34
      ],
      "repathRoam": [
        0.91,
        0.46
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 49,
    "name": "Crypt Nook",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 488031,
    "time": 216,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.221
    },
    "lamps": {
      "startLitChance": 0.171
    },
    "ghost": {
      "hunt": 115,
      "roam": 66,
      "flee": 153,
      "dorm": 3.8,
      "chaseP": 0.69,
      "repathHunt": [
        0.55,
        0.33
      ],
      "repathRoam": [
        0.9,
        0.45
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 50,
    "name": "Warden Attic",
    "objective": "Escape the house with the full code.",
    "seed": 495950,
    "time": 215,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.22
    },
    "lamps": {
      "startLitChance": 0.17
    },
    "ghost": {
      "hunt": 116,
      "roam": 66,
      "flee": 153,
      "dorm": 3.8,
      "chaseP": 0.69,
      "repathHunt": [
        0.55,
        0.33
      ],
      "repathRoam": [
        0.9,
        0.45
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 51,
    "name": "Thorn Parlor",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 503869,
    "time": 214,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.219
    },
    "lamps": {
      "startLitChance": 0.169
    },
    "ghost": {
      "hunt": 116,
      "roam": 66,
      "flee": 152,
      "dorm": 3.7,
      "chaseP": 0.69,
      "repathHunt": [
        0.55,
        0.33
      ],
      "repathRoam": [
        0.9,
        0.45
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 52,
    "name": "Iron Lung",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 511788,
    "time": 213,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.218
    },
    "lamps": {
      "startLitChance": 0.168
    },
    "ghost": {
      "hunt": 117,
      "roam": 66,
      "flee": 152,
      "dorm": 3.7,
      "chaseP": 0.69,
      "repathHunt": [
        0.54,
        0.32
      ],
      "repathRoam": [
        0.89,
        0.45
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 53,
    "name": "Night Ledger",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 519707,
    "time": 212,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.216
    },
    "lamps": {
      "startLitChance": 0.167
    },
    "ghost": {
      "hunt": 117,
      "roam": 67,
      "flee": 151,
      "dorm": 3.6,
      "chaseP": 0.7,
      "repathHunt": [
        0.54,
        0.32
      ],
      "repathRoam": [
        0.89,
        0.45
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 54,
    "name": "Pale Cellar",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 527626,
    "time": 211,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.215
    },
    "lamps": {
      "startLitChance": 0.166
    },
    "ghost": {
      "hunt": 118,
      "roam": 67,
      "flee": 151,
      "dorm": 3.6,
      "chaseP": 0.7,
      "repathHunt": [
        0.54,
        0.32
      ],
      "repathRoam": [
        0.88,
        0.44
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 55,
    "name": "Grim Foyer",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 535545,
    "time": 211,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.214
    },
    "lamps": {
      "startLitChance": 0.165
    },
    "ghost": {
      "hunt": 118,
      "roam": 67,
      "flee": 151,
      "dorm": 3.6,
      "chaseP": 0.7,
      "repathHunt": [
        0.53,
        0.32
      ],
      "repathRoam": [
        0.88,
        0.44
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 56,
    "name": "Howl Passage",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 543464,
    "time": 210,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.213
    },
    "lamps": {
      "startLitChance": 0.164
    },
    "ghost": {
      "hunt": 119,
      "roam": 67,
      "flee": 150,
      "dorm": 3.5,
      "chaseP": 0.7,
      "repathHunt": [
        0.53,
        0.32
      ],
      "repathRoam": [
        0.88,
        0.44
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 57,
    "name": "Cinder Room",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 551383,
    "time": 209,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.212
    },
    "lamps": {
      "startLitChance": 0.163
    },
    "ghost": {
      "hunt": 119,
      "roam": 68,
      "flee": 150,
      "dorm": 3.5,
      "chaseP": 0.71,
      "repathHunt": [
        0.53,
        0.32
      ],
      "repathRoam": [
        0.87,
        0.43
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 58,
    "name": "Dusklight",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 559302,
    "time": 208,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.21
    },
    "lamps": {
      "startLitChance": 0.162
    },
    "ghost": {
      "hunt": 120,
      "roam": 68,
      "flee": 150,
      "dorm": 3.5,
      "chaseP": 0.71,
      "repathHunt": [
        0.53,
        0.32
      ],
      "repathRoam": [
        0.87,
        0.43
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 59,
    "name": "Ruin Study",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 567221,
    "time": 207,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.209
    },
    "lamps": {
      "startLitChance": 0.161
    },
    "ghost": {
      "hunt": 120,
      "roam": 68,
      "flee": 149,
      "dorm": 3.4,
      "chaseP": 0.71,
      "repathHunt": [
        0.52,
        0.31
      ],
      "repathRoam": [
        0.86,
        0.43
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 60,
    "name": "Sable Kitchen",
    "objective": "Escape the house with the full code.",
    "seed": 575140,
    "time": 206,
    "nerves": 3,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.208
    },
    "lamps": {
      "startLitChance": 0.16
    },
    "ghost": {
      "hunt": 121,
      "roam": 68,
      "flee": 149,
      "dorm": 3.4,
      "chaseP": 0.71,
      "repathHunt": [
        0.52,
        0.31
      ],
      "repathRoam": [
        0.86,
        0.43
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 61,
    "name": "Witch Mark",
    "objective": "Escape the house with the full code.",
    "seed": 583059,
    "time": 205,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.207
    },
    "lamps": {
      "startLitChance": 0.159
    },
    "ghost": {
      "hunt": 122,
      "roam": 68,
      "flee": 149,
      "dorm": 3.4,
      "chaseP": 0.71,
      "repathHunt": [
        0.52,
        0.31
      ],
      "repathRoam": [
        0.86,
        0.43
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 62,
    "name": "Grave Draft",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 590978,
    "time": 204,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.206
    },
    "lamps": {
      "startLitChance": 0.158
    },
    "ghost": {
      "hunt": 122,
      "roam": 69,
      "flee": 148,
      "dorm": 3.3,
      "chaseP": 0.72,
      "repathHunt": [
        0.51,
        0.31
      ],
      "repathRoam": [
        0.85,
        0.42
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 63,
    "name": "Hollow Bell",
    "objective": "Escape the house with the full code.",
    "seed": 598897,
    "time": 203,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.204
    },
    "lamps": {
      "startLitChance": 0.157
    },
    "ghost": {
      "hunt": 123,
      "roam": 69,
      "flee": 148,
      "dorm": 3.3,
      "chaseP": 0.72,
      "repathHunt": [
        0.51,
        0.31
      ],
      "repathRoam": [
        0.85,
        0.42
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 64,
    "name": "Murk Vault",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 606816,
    "time": 202,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.203
    },
    "lamps": {
      "startLitChance": 0.156
    },
    "ghost": {
      "hunt": 123,
      "roam": 69,
      "flee": 148,
      "dorm": 3.3,
      "chaseP": 0.72,
      "repathHunt": [
        0.51,
        0.31
      ],
      "repathRoam": [
        0.84,
        0.42
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 65,
    "name": "Deadbolt",
    "objective": "Escape the house with the full code.",
    "seed": 614735,
    "time": 202,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.202
    },
    "lamps": {
      "startLitChance": 0.155
    },
    "ghost": {
      "hunt": 124,
      "roam": 69,
      "flee": 147,
      "dorm": 3.2,
      "chaseP": 0.72,
      "repathHunt": [
        0.5,
        0.3
      ],
      "repathRoam": [
        0.84,
        0.42
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 66,
    "name": "Shiver Hall",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 622654,
    "time": 201,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.201
    },
    "lamps": {
      "startLitChance": 0.154
    },
    "ghost": {
      "hunt": 124,
      "roam": 70,
      "flee": 147,
      "dorm": 3.2,
      "chaseP": 0.73,
      "repathHunt": [
        0.5,
        0.3
      ],
      "repathRoam": [
        0.84,
        0.42
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 67,
    "name": "Gallows Nook",
    "objective": "Escape the house with the full code.",
    "seed": 630573,
    "time": 200,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.2
    },
    "lamps": {
      "startLitChance": 0.153
    },
    "ghost": {
      "hunt": 125,
      "roam": 70,
      "flee": 147,
      "dorm": 3.2,
      "chaseP": 0.73,
      "repathHunt": [
        0.5,
        0.3
      ],
      "repathRoam": [
        0.83,
        0.41
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 68,
    "name": "Blackout",
    "objective": "Escape the house with the full code.",
    "seed": 638492,
    "time": 199,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.198
    },
    "lamps": {
      "startLitChance": 0.152
    },
    "ghost": {
      "hunt": 125,
      "roam": 70,
      "flee": 146,
      "dorm": 3.1,
      "chaseP": 0.73,
      "repathHunt": [
        0.5,
        0.3
      ],
      "repathRoam": [
        0.83,
        0.41
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 69,
    "name": "Last Candle",
    "objective": "Escape the house with the full code.",
    "seed": 646411,
    "time": 198,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.197
    },
    "lamps": {
      "startLitChance": 0.151
    },
    "ghost": {
      "hunt": 126,
      "roam": 70,
      "flee": 146,
      "dorm": 3.1,
      "chaseP": 0.73,
      "repathHunt": [
        0.49,
        0.29
      ],
      "repathRoam": [
        0.82,
        0.41
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 70,
    "name": "Raven Room",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 654330,
    "time": 197,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.196
    },
    "lamps": {
      "startLitChance": 0.15
    },
    "ghost": {
      "hunt": 127,
      "roam": 70,
      "flee": 146,
      "dorm": 3,
      "chaseP": 0.73,
      "repathHunt": [
        0.49,
        0.29
      ],
      "repathRoam": [
        0.82,
        0.41
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 71,
    "name": "Tomb Stairs",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 662249,
    "time": 196,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.195
    },
    "lamps": {
      "startLitChance": 0.149
    },
    "ghost": {
      "hunt": 127,
      "roam": 71,
      "flee": 145,
      "dorm": 3,
      "chaseP": 0.74,
      "repathHunt": [
        0.49,
        0.29
      ],
      "repathRoam": [
        0.82,
        0.41
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 72,
    "name": "Ashen Gate",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 670168,
    "time": 195,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.194
    },
    "lamps": {
      "startLitChance": 0.148
    },
    "ghost": {
      "hunt": 128,
      "roam": 71,
      "flee": 145,
      "dorm": 3,
      "chaseP": 0.74,
      "repathHunt": [
        0.48,
        0.29
      ],
      "repathRoam": [
        0.81,
        0.41
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 73,
    "name": "Bleeding Wall",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 678087,
    "time": 194,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.192
    },
    "lamps": {
      "startLitChance": 0.147
    },
    "ghost": {
      "hunt": 128,
      "roam": 71,
      "flee": 144,
      "dorm": 2.9,
      "chaseP": 0.74,
      "repathHunt": [
        0.48,
        0.29
      ],
      "repathRoam": [
        0.81,
        0.41
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 74,
    "name": "Frost Cellar",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 686006,
    "time": 193,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.191
    },
    "lamps": {
      "startLitChance": 0.146
    },
    "ghost": {
      "hunt": 129,
      "roam": 71,
      "flee": 144,
      "dorm": 2.9,
      "chaseP": 0.74,
      "repathHunt": [
        0.48,
        0.29
      ],
      "repathRoam": [
        0.8,
        0.4
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 75,
    "name": "Doom Parlor",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 693925,
    "time": 193,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 5,
      "ground": 5,
      "basement": 4
    },
    "doors": {
      "openChance": 0.19
    },
    "lamps": {
      "startLitChance": 0.145
    },
    "ghost": {
      "hunt": 129,
      "roam": 72,
      "flee": 144,
      "dorm": 2.9,
      "chaseP": 0.74,
      "repathHunt": [
        0.47,
        0.28
      ],
      "repathRoam": [
        0.8,
        0.4
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 76,
    "name": "Wail Attic",
    "objective": "Escape the house with the full code.",
    "seed": 701844,
    "time": 192,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.189
    },
    "lamps": {
      "startLitChance": 0.144
    },
    "ghost": {
      "hunt": 130,
      "roam": 72,
      "flee": 143,
      "dorm": 2.8,
      "chaseP": 0.75,
      "repathHunt": [
        0.47,
        0.28
      ],
      "repathRoam": [
        0.8,
        0.4
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 77,
    "name": "No Return",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 709763,
    "time": 191,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.188
    },
    "lamps": {
      "startLitChance": 0.143
    },
    "ghost": {
      "hunt": 130,
      "roam": 72,
      "flee": 143,
      "dorm": 2.8,
      "chaseP": 0.75,
      "repathHunt": [
        0.47,
        0.28
      ],
      "repathRoam": [
        0.79,
        0.4
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 78,
    "name": "Iron Silence",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 717682,
    "time": 190,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.186
    },
    "lamps": {
      "startLitChance": 0.142
    },
    "ghost": {
      "hunt": 131,
      "roam": 72,
      "flee": 143,
      "dorm": 2.8,
      "chaseP": 0.75,
      "repathHunt": [
        0.47,
        0.28
      ],
      "repathRoam": [
        0.79,
        0.4
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 79,
    "name": "Cryptic Map",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 725601,
    "time": 189,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.185
    },
    "lamps": {
      "startLitChance": 0.141
    },
    "ghost": {
      "hunt": 131,
      "roam": 72,
      "flee": 142,
      "dorm": 2.7,
      "chaseP": 0.75,
      "repathHunt": [
        0.46,
        0.28
      ],
      "repathRoam": [
        0.78,
        0.39
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 80,
    "name": "Haunt Core",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 733520,
    "time": 188,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.184
    },
    "lamps": {
      "startLitChance": 0.14
    },
    "ghost": {
      "hunt": 132,
      "roam": 73,
      "flee": 142,
      "dorm": 2.7,
      "chaseP": 0.76,
      "repathHunt": [
        0.46,
        0.28
      ],
      "repathRoam": [
        0.78,
        0.39
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 2,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 81,
    "name": "Midnight Lock",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 741439,
    "time": 187,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.183
    },
    "lamps": {
      "startLitChance": 0.139
    },
    "ghost": {
      "hunt": 133,
      "roam": 73,
      "flee": 142,
      "dorm": 2.7,
      "chaseP": 0.76,
      "repathHunt": [
        0.46,
        0.28
      ],
      "repathRoam": [
        0.78,
        0.39
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 82,
    "name": "Soul Pantry",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 749358,
    "time": 186,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.182
    },
    "lamps": {
      "startLitChance": 0.138
    },
    "ghost": {
      "hunt": 133,
      "roam": 73,
      "flee": 141,
      "dorm": 2.6,
      "chaseP": 0.76,
      "repathHunt": [
        0.45,
        0.27
      ],
      "repathRoam": [
        0.77,
        0.39
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 83,
    "name": "Void Stairs",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 757277,
    "time": 185,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.18
    },
    "lamps": {
      "startLitChance": 0.137
    },
    "ghost": {
      "hunt": 134,
      "roam": 73,
      "flee": 141,
      "dorm": 2.6,
      "chaseP": 0.76,
      "repathHunt": [
        0.45,
        0.27
      ],
      "repathRoam": [
        0.77,
        0.39
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 84,
    "name": "Dusk Requiem",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 765196,
    "time": 184,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.179
    },
    "lamps": {
      "startLitChance": 0.136
    },
    "ghost": {
      "hunt": 134,
      "roam": 73,
      "flee": 141,
      "dorm": 2.6,
      "chaseP": 0.76,
      "repathHunt": [
        0.45,
        0.27
      ],
      "repathRoam": [
        0.76,
        0.38
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 85,
    "name": "Bone Chapel",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 773115,
    "time": 184,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.178
    },
    "lamps": {
      "startLitChance": 0.135
    },
    "ghost": {
      "hunt": 135,
      "roam": 74,
      "flee": 140,
      "dorm": 2.5,
      "chaseP": 0.77,
      "repathHunt": [
        0.44,
        0.26
      ],
      "repathRoam": [
        0.76,
        0.38
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 86,
    "name": "Final Ledger",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 781034,
    "time": 183,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.177
    },
    "lamps": {
      "startLitChance": 0.134
    },
    "ghost": {
      "hunt": 135,
      "roam": 74,
      "flee": 140,
      "dorm": 2.5,
      "chaseP": 0.77,
      "repathHunt": [
        0.44,
        0.26
      ],
      "repathRoam": [
        0.76,
        0.38
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 87,
    "name": "Grim Reliquary",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 788953,
    "time": 182,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.176
    },
    "lamps": {
      "startLitChance": 0.133
    },
    "ghost": {
      "hunt": 136,
      "roam": 74,
      "flee": 140,
      "dorm": 2.5,
      "chaseP": 0.77,
      "repathHunt": [
        0.44,
        0.26
      ],
      "repathRoam": [
        0.75,
        0.38
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 88,
    "name": "Blood Omen",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 796872,
    "time": 181,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.174
    },
    "lamps": {
      "startLitChance": 0.132
    },
    "ghost": {
      "hunt": 136,
      "roam": 74,
      "flee": 139,
      "dorm": 2.4,
      "chaseP": 0.77,
      "repathHunt": [
        0.44,
        0.26
      ],
      "repathRoam": [
        0.75,
        0.38
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 89,
    "name": "Abyss Hall",
    "objective": "Find the clues in the dark and unlock your way out.",
    "seed": 804791,
    "time": 180,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.173
    },
    "lamps": {
      "startLitChance": 0.131
    },
    "ghost": {
      "hunt": 137,
      "roam": 75,
      "flee": 139,
      "dorm": 2.4,
      "chaseP": 0.78,
      "repathHunt": [
        0.43,
        0.26
      ],
      "repathRoam": [
        0.74,
        0.37
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 90,
    "name": "Wraith Kitchen",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 812710,
    "time": 179,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.172
    },
    "lamps": {
      "startLitChance": 0.13
    },
    "ghost": {
      "hunt": 138,
      "roam": 75,
      "flee": 139,
      "dorm": 2.3,
      "chaseP": 0.78,
      "repathHunt": [
        0.43,
        0.26
      ],
      "repathRoam": [
        0.74,
        0.37
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 91,
    "name": "Nightmare Vault",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 820629,
    "time": 178,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.171
    },
    "lamps": {
      "startLitChance": 0.129
    },
    "ghost": {
      "hunt": 138,
      "roam": 75,
      "flee": 138,
      "dorm": 2.3,
      "chaseP": 0.78,
      "repathHunt": [
        0.43,
        0.26
      ],
      "repathRoam": [
        0.74,
        0.37
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 92,
    "name": "Phantom Core",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 828548,
    "time": 177,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.17
    },
    "lamps": {
      "startLitChance": 0.128
    },
    "ghost": {
      "hunt": 139,
      "roam": 75,
      "flee": 138,
      "dorm": 2.3,
      "chaseP": 0.78,
      "repathHunt": [
        0.42,
        0.25
      ],
      "repathRoam": [
        0.73,
        0.36
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 93,
    "name": "Dread Apex",
    "objective": "Escape the house with the full code.",
    "seed": 836467,
    "time": 176,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.168
    },
    "lamps": {
      "startLitChance": 0.127
    },
    "ghost": {
      "hunt": 139,
      "roam": 75,
      "flee": 137,
      "dorm": 2.2,
      "chaseP": 0.78,
      "repathHunt": [
        0.42,
        0.25
      ],
      "repathRoam": [
        0.73,
        0.36
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 94,
    "name": "The Last Key",
    "objective": "Escape the house with the full code.",
    "seed": 844386,
    "time": 175,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.167
    },
    "lamps": {
      "startLitChance": 0.126
    },
    "ghost": {
      "hunt": 140,
      "roam": 76,
      "flee": 137,
      "dorm": 2.2,
      "chaseP": 0.79,
      "repathHunt": [
        0.42,
        0.25
      ],
      "repathRoam": [
        0.72,
        0.36
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 95,
    "name": "House Heart",
    "objective": "Find 4 clues and escape the front door.",
    "seed": 852305,
    "time": 175,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.166
    },
    "lamps": {
      "startLitChance": 0.125
    },
    "ghost": {
      "hunt": 140,
      "roam": 76,
      "flee": 137,
      "dorm": 2.2,
      "chaseP": 0.79,
      "repathHunt": [
        0.41,
        0.25
      ],
      "repathRoam": [
        0.72,
        0.36
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 96,
    "name": "Black Mass",
    "objective": "Escape the house with the full code.",
    "seed": 860224,
    "time": 174,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.165
    },
    "lamps": {
      "startLitChance": 0.124
    },
    "ghost": {
      "hunt": 141,
      "roam": 76,
      "flee": 136,
      "dorm": 2.1,
      "chaseP": 0.79,
      "repathHunt": [
        0.41,
        0.25
      ],
      "repathRoam": [
        0.72,
        0.36
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 97,
    "name": "Final Breath",
    "objective": "Uncover the code and flee before the ghost closes in.",
    "seed": 868143,
    "time": 173,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.164
    },
    "lamps": {
      "startLitChance": 0.123
    },
    "ghost": {
      "hunt": 141,
      "roam": 76,
      "flee": 136,
      "dorm": 2.1,
      "chaseP": 0.79,
      "repathHunt": [
        0.41,
        0.25
      ],
      "repathRoam": [
        0.71,
        0.35
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 98,
    "name": "The Long Dark",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 876062,
    "time": 172,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.162
    },
    "lamps": {
      "startLitChance": 0.122
    },
    "ghost": {
      "hunt": 142,
      "roam": 77,
      "flee": 136,
      "dorm": 2.1,
      "chaseP": 0.8,
      "repathHunt": [
        0.41,
        0.25
      ],
      "repathRoam": [
        0.71,
        0.35
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 99,
    "name": "Nocturne",
    "objective": "Gather all clues, find the key, and escape.",
    "seed": 883981,
    "time": 171,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.161
    },
    "lamps": {
      "startLitChance": 0.121
    },
    "ghost": {
      "hunt": 142,
      "roam": 77,
      "flee": 135,
      "dorm": 2,
      "chaseP": 0.8,
      "repathHunt": [
        0.4,
        0.24
      ],
      "repathRoam": [
        0.7,
        0.35
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  },
  {
    "id": 100,
    "name": "The Hundredth Door",
    "objective": "Escape the house with the full code.",
    "seed": 891900,
    "time": 170,
    "nerves": 2,
    "rooms": {
      "attic": 4,
      "upper": 6,
      "ground": 6,
      "basement": 4
    },
    "doors": {
      "openChance": 0.16
    },
    "lamps": {
      "startLitChance": 0.12
    },
    "ghost": {
      "hunt": 143,
      "roam": 77,
      "flee": 135,
      "dorm": 2,
      "chaseP": 0.8,
      "repathHunt": [
        0.4,
        0.24
      ],
      "repathRoam": [
        0.7,
        0.35
      ]
    },
    "items": {
      "batteries": 2,
      "matches": 1,
      "salts": 1
    },
    "requiredClues": 4,
    "hasNote": true,
    "hasKey": true
  }
];

export function generateCampaignLevel(levelNum: number): HauntedLevelDef {
  const n = Math.max(ENDLESS_BASE, levelNum | 0);
  const t = Math.min(1, (n - 100) / 120);
  const seed = (n * 2654435761) >>> 0;
  const roomBoost = n >= 140 ? 2 : 1;
  return {
    id: n,
    name: `Endless Haunt ${n - 100}`,
    objective: "Find 4 clues and escape the endless house.",
    seed,
    time: Math.max(140, Math.round(170 - t * 25)),
    nerves: 2,
    rooms: { attic: 4, upper: 5 + roomBoost, ground: 5 + roomBoost, basement: 4 },
    doors: { openChance: Math.max(0.1, Number((0.16 - t * 0.04).toFixed(3))) },
    lamps: { startLitChance: Math.max(0.07, Number((0.12 - t * 0.03).toFixed(3))) },
    ghost: {
      hunt: Math.round(143 + t * 35),
      roam: Math.round(77 + t * 18),
      flee: Math.round(135 - t * 15),
      dorm: Math.max(1.2, Number((2 - t * 0.6).toFixed(1))),
      chaseP: Math.min(0.88, Number((0.8 + t * 0.06).toFixed(2))),
      repathHunt: [
        Math.max(0.25, Number((0.4 - t * 0.1).toFixed(2))),
        Math.max(0.15, Number((0.24 - t * 0.06).toFixed(2))),
      ],
      repathRoam: [
        Math.max(0.35, Number((0.7 - t * 0.2).toFixed(2))),
        Math.max(0.2, Number((0.35 - t * 0.1).toFixed(2))),
      ],
    },
    items: { batteries: n >= 130 ? 1 : 2, matches: 1, salts: n >= 150 ? 0 : 1 },
    requiredClues: 4,
    hasNote: true,
    hasKey: true,
    endless: true,
  };
}

export function getLevelDef(levelNum: number): HauntedLevelDef {
  const n = Math.max(1, levelNum | 0);
  if (n <= CAMPAIGN_LEVELS) {
    const legacy = LEGACY_LEVELS[n - 1];
    if (legacy) return legacy;
  }
  return generateCampaignLevel(n);
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const hauntedHouseCampaign: LevelCampaign<HauntedLevelDef> = {
  gameId: "haunted-house",
  levels: staticLevels("haunted-house", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `haunted-house-${index}`,
      index,
      difficulty: difficultyFor(index),
      data: generateCampaignLevel(index),
    };
  },
};

/** Level definition for any 1-based index (static 1-100, generated 101+). */
export function levelConfig(index: number): HauntedLevelDef {
  return getLevel(hauntedHouseCampaign, index).data;
}

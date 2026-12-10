/*
 * Campaign data for sling-puck. Levels 1-100 are the handcrafted setups
 * ported from Gaming/sling-puck.js; 101+ is the legacy deterministic endless
 * generator (seeded mulberry32, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  ARENA_BOTTOM,
  ARENA_LEFT,
  ARENA_RIGHT,
  BOARD_HEIGHT,
  BOARD_WIDTH,
  PUCK_RADIUS,
  PUCKS_PER_SIDE,
  WALL_BOTTOM,
  WALL_MID,
  clamp,
  lineClear,
  mulberry32,
  type AiParams,
  type Bumper,
  type SlingPuckLevelData,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel extends SlingPuckLevelData {
  id: number;
}

/* Ported verbatim from Gaming/sling-puck.js (100 handcrafted setups). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [

  {
    id:1,
    name:"Opening",
    gap:{c:200,w:145},
    bumpers:[],
    pucks:[{x:92,y:378},{x:188,y:378},{x:284,y:378},{x:140,y:420},{x:236,y:420}],
    ai:{delayMin:1.8,delayMax:2.6,aimError:0.18,powerMin:400,powerMax:520},
    objective:{type:"clear",parTime:90,parShots:18}
  },
  {
    id:2,
    name:"Wide Lane",
    gap:{c:170,w:144},
    bumpers:[],
    pucks:[{x:88,y:403},{x:205,y:371},{x:322,y:400},{x:134,y:438},{x:261,y:447}],
    ai:{delayMin:1.79,delayMax:2.58,aimError:0.178,powerMin:401,powerMax:522},
    objective:{type:"clear",parTime:90,parShots:18}
  },
  {
    id:3,
    name:"Offset",
    gap:{c:230,w:144},
    bumpers:[],
    pucks:[{x:128,y:375},{x:277,y:372},{x:211,y:419},{x:110,y:466},{x:279,y:463}],
    ai:{delayMin:1.78,delayMax:2.57,aimError:0.177,powerMin:402,powerMax:524},
    objective:{type:"clear",parTime:89,parShots:18}
  },
  {
    id:4,
    name:"Soft Angle",
    gap:{c:185,w:143},
    bumpers:[],
    pucks:[{x:73,y:412},{x:149,y:388},{x:250,y:373},{x:326,y:409},{x:202,y:470}],
    ai:{delayMin:1.76,delayMax:2.56,aimError:0.175,powerMin:404,powerMax:525},
    objective:{type:"clear",parTime:89,parShots:18}
  },
  {
    id:5,
    name:"Twin Pins",
    gap:{c:215,w:143},
    bumpers:[],
    pucks:[{x:103,y:359},{x:206,y:353},{x:309,y:368},{x:162,y:442},{x:240,y:436}],
    ai:{delayMin:1.75,delayMax:2.54,aimError:0.174,powerMin:405,powerMax:527},
    objective:{type:"clear",parTime:88,parShots:18}
  },
  {
    id:6,
    name:"First Bumper",
    gap:{c:160,w:142},
    bumpers:[{x:201,y:426,r:13}],
    pucks:[{x:118,y:396},{x:268,y:399},{x:208,y:362},{x:83,y:475},{x:313,y:478}],
    ai:{delayMin:1.74,delayMax:2.52,aimError:0.172,powerMin:406,powerMax:529},
    objective:{type:"clear",parTime:88,parShots:18}
  },
  {
    id:7,
    name:"Side Drift",
    gap:{c:240,w:142},
    bumpers:[{x:190,y:430,r:11}],
    pucks:[{x:68,y:378},{x:190,y:397},{x:337,y:381},{x:129,y:473},{x:261,y:464}],
    ai:{delayMin:1.73,delayMax:2.51,aimError:0.17,powerMin:407,powerMax:531},
    objective:{type:"clear",parTime:87,parShots:18}
  },
  {
    id:8,
    name:"Center Gap",
    gap:{c:200,w:141},
    bumpers:[{x:216,y:434,r:12}],
    pucks:[{x:118,y:355},{x:182,y:438},{x:296,y:355},{x:155,y:490},{x:254,y:490}],
    ai:{delayMin:1.72,delayMax:2.5,aimError:0.169,powerMin:408,powerMax:533},
    objective:{type:"clear",parTime:87,parShots:18}
  },
  {
    id:9,
    name:"Narrowing",
    gap:{c:175,w:141},
    bumpers:[{x:205,y:409,r:13}],
    pucks:[{x:88,y:438},{x:164,y:371},{x:240,y:380},{x:316,y:423},{x:192,y:492}],
    ai:{delayMin:1.7,delayMax:2.48,aimError:0.167,powerMin:410,powerMax:534},
    objective:{type:"clear",parTime:86,parShots:18}
  },
  {
    id:10,
    name:"Steady Aim",
    gap:{c:225,w:140},
    bumpers:[{x:194,y:413,r:11}],
    pucks:[{x:203,y:360},{x:111,y:412},{x:284,y:409},{x:72,y:471},{x:325,y:468}],
    ai:{delayMin:1.69,delayMax:2.46,aimError:0.166,powerMin:411,powerMax:536},
    objective:{type:"clear",parTime:86,parShots:18}
  },
  {
    id:11,
    name:"Crosswind",
    gap:{c:185,w:140},
    bumpers:[{x:183,y:417,r:12}],
    pucks:[{x:92,y:390},{x:209,y:395},{x:299,y:381},{x:150,y:429},{x:241,y:435}],
    ai:{delayMin:1.68,delayMax:2.45,aimError:0.164,powerMin:412,powerMax:538},
    objective:{type:"clear",parTime:85,parShots:17}
  },
  {
    id:12,
    name:"Bumper Pair",
    gap:{c:185,w:139},
    bumpers:[{x:209,y:421,r:13}],
    pucks:[{x:88,y:394},{x:200,y:368},{x:312,y:403},{x:144,y:447},{x:266,y:441}],
    ai:{delayMin:1.67,delayMax:2.44,aimError:0.162,powerMin:413,powerMax:540},
    objective:{type:"clear",parTime:85,parShots:17}
  },
  {
    id:13,
    name:"High Post",
    gap:{c:215,w:138},
    bumpers:[{x:198,y:425,r:11}],
    pucks:[{x:128,y:366},{x:272,y:369},{x:221,y:402},{x:120,y:475},{x:284,y:478}],
    ai:{delayMin:1.66,delayMax:2.42,aimError:0.161,powerMin:414,powerMax:542},
    objective:{type:"clear",parTime:84,parShots:17}
  },
  {
    id:14,
    name:"Low Post",
    gap:{c:200,w:138},
    bumpers:[{x:187,y:429,r:12}],
    pucks:[{x:73,y:403},{x:169,y:385},{x:240,y:376},{x:311,y:418},{x:207,y:464}],
    ai:{delayMin:1.64,delayMax:2.41,aimError:0.159,powerMin:416,powerMax:543},
    objective:{type:"clear",parTime:84,parShots:17}
  },
  {
    id:15,
    name:"Split Lane",
    gap:{c:200,w:137},
    bumpers:[{x:213,y:433,r:13}],
    pucks:[{x:103,y:350},{x:201,y:350},{x:299,y:350},{x:147,y:430},{x:248,y:430}],
    ai:{delayMin:1.63,delayMax:2.39,aimError:0.158,powerMin:417,powerMax:545},
    objective:{type:"clear",parTime:83,parShots:17}
  },
  {
    id:16,
    name:"Corner Pocket",
    gap:{c:175,w:137},
    bumpers:[{x:152,y:388,r:11},{x:262,y:448,r:12}],
    pucks:[{x:118,y:408},{x:263,y:396},{x:198,y:365},{x:93,y:463},{x:318,y:472}],
    ai:{delayMin:1.62,delayMax:2.38,aimError:0.156,powerMin:418,powerMax:547},
    objective:{type:"clear",parTime:83,parShots:17}
  },
  {
    id:17,
    name:"Middle Pin",
    gap:{c:225,w:136},
    bumpers:[{x:141,y:392,r:12},{x:264,y:434,r:13}],
    pucks:[{x:68,y:390},{x:210,y:407},{x:327,y:384},{x:139,y:461},{x:267,y:469}],
    ai:{delayMin:1.61,delayMax:2.36,aimError:0.154,powerMin:419,powerMax:549},
    objective:{type:"clear",parTime:82,parShots:17}
  },
  {
    id:18,
    name:"Tilted Gap",
    gap:{c:215,w:136},
    bumpers:[{x:167,y:396,r:13},{x:266,y:449,r:11}],
    pucks:[{x:118,y:367},{x:202,y:453},{x:286,y:358},{x:140,y:499},{x:259,y:505}],
    ai:{delayMin:1.6,delayMax:2.35,aimError:0.153,powerMin:420,powerMax:551},
    objective:{type:"clear",parTime:82,parShots:17}
  },
  {
    id:19,
    name:"Double Block",
    gap:{c:160,w:135},
    bumpers:[{x:156,y:400,r:11},{x:268,y:435,r:12}],
    pucks:[{x:88,y:429},{x:159,y:367},{x:230,y:383},{x:302,y:432},{x:197,y:486}],
    ai:{delayMin:1.58,delayMax:2.33,aimError:0.151,powerMin:422,powerMax:552},
    objective:{type:"clear",parTime:81,parShots:17}
  },
  {
    id:20,
    name:"Warm Up End",
    gap:{c:240,w:135},
    bumpers:[{x:145,y:404,r:12},{x:233,y:450,r:13}],
    pucks:[{x:203,y:351},{x:113,y:415},{x:274,y:412},{x:82,y:480},{x:330,y:483}],
    ai:{delayMin:1.57,delayMax:2.31,aimError:0.15,powerMin:423,powerMax:554},
    objective:{type:"clear",parTime:81,parShots:17}
  },
  {
    id:21,
    name:"Pin Alley",
    gap:{c:175,w:134},
    bumpers:[{x:134,y:408,r:13},{x:235,y:436,r:11}],
    pucks:[{x:92,y:381},{x:203,y:393},{x:289,y:384},{x:160,y:438},{x:263,y:418}],
    ai:{delayMin:1.56,delayMax:2.3,aimError:0.148,powerMin:424,powerMax:556},
    objective:{type:"clear",parTime:80,parShots:16}
  },
  {
    id:22,
    name:"Offset Pair",
    gap:{c:145,w:133},
    bumpers:[{x:160,y:412,r:11},{x:237,y:451,r:12}],
    pucks:[{x:88,y:385},{x:195,y:365},{x:302,y:385},{x:129,y:435},{x:271,y:435}],
    ai:{delayMin:1.55,delayMax:2.29,aimError:0.146,powerMin:425,powerMax:558},
    objective:{type:"clear",parTime:80,parShots:16}
  },
  {
    id:23,
    name:"Gate Shift",
    gap:{c:255,w:133},
    bumpers:[{x:149,y:387,r:12},{x:239,y:437,r:13}],
    pucks:[{x:118,y:374},{x:292,y:366},{x:191,y:425},{x:105,y:463},{x:289,y:472}],
    ai:{delayMin:1.54,delayMax:2.27,aimError:0.145,powerMin:426,powerMax:560},
    objective:{type:"clear",parTime:79,parShots:16}
  },
  {
    id:24,
    name:"Bumper Trio",
    gap:{c:210,w:132},
    bumpers:[{x:138,y:391,r:13},{x:241,y:452,r:11}],
    pucks:[{x:73,y:415},{x:171,y:380},{x:230,y:379},{x:321,y:406},{x:209,y:459}],
    ai:{delayMin:1.52,delayMax:2.25,aimError:0.143,powerMin:428,powerMax:561},
    objective:{type:"clear",parTime:79,parShots:16}
  },
  {
    id:25,
    name:"Tight Lane",
    gap:{c:190,w:132},
    bumpers:[{x:164,y:395,r:11},{x:243,y:438,r:12}],
    pucks:[{x:103,y:362},{x:196,y:368},{x:289,y:353},{x:157,y:439},{x:267,y:462}],
    ai:{delayMin:1.51,delayMax:2.24,aimError:0.142,powerMin:429,powerMax:563},
    objective:{type:"clear",parTime:78,parShots:16}
  },
  {
    id:26,
    name:"High Bounce",
    gap:{c:136,w:131},
    bumpers:[{x:153,y:399,r:12},{x:245,y:453,r:13}],
    pucks:[{x:118,y:399},{x:258,y:393},{x:188,y:368},{x:78,y:472},{x:298,y:466}],
    ai:{delayMin:1.5,delayMax:2.23,aimError:0.14,powerMin:430,powerMax:565},
    objective:{type:"clear",parTime:78,parShots:16}
  },
  {
    id:27,
    name:"Low Bounce",
    gap:{c:265,w:131},
    bumpers:[{x:142,y:403,r:13},{x:247,y:439,r:11}],
    pucks:[{x:68,y:381},{x:205,y:404},{x:342,y:387},{x:124,y:470},{x:271,y:473}],
    ai:{delayMin:1.49,delayMax:2.21,aimError:0.138,powerMin:431,powerMax:567},
    objective:{type:"clear",parTime:77,parShots:16}
  },
  {
    id:28,
    name:"Side Squeeze",
    gap:{c:225,w:130},
    bumpers:[{x:168,y:407,r:11},{x:249,y:454,r:12}],
    pucks:[{x:118,y:358},{x:197,y:450},{x:301,y:361},{x:150,y:505},{x:239,y:499}],
    ai:{delayMin:1.48,delayMax:2.2,aimError:0.137,powerMin:432,powerMax:569},
    objective:{type:"clear",parTime:77,parShots:16}
  },
  {
    id:29,
    name:"Center Post",
    gap:{c:150,w:130},
    bumpers:[{x:157,y:411,r:12},{x:251,y:440,r:13}],
    pucks:[{x:88,y:420},{x:154,y:365},{x:245,y:365},{x:311,y:420},{x:202,y:480}],
    ai:{delayMin:1.46,delayMax:2.18,aimError:0.135,powerMin:434,powerMax:570},
    objective:{type:"clear",parTime:76,parShots:16}
  },
  {
    id:30,
    name:"Trick Shot",
    gap:{c:200,w:129},
    bumpers:[{x:146,y:386,r:13},{x:253,y:426,r:11}],
    pucks:[{x:203,y:363},{x:121,y:411},{x:289,y:415},{x:92,y:468},{x:310,y:477}],
    ai:{delayMin:1.45,delayMax:2.17,aimError:0.134,powerMin:435,powerMax:572},
    objective:{type:"clear",parTime:76,parShots:16}
  },
  {
    id:31,
    name:"Pin Garden",
    gap:{c:200,w:129},
    bumpers:[{x:185,y:370,r:12},{x:135,y:451,r:11},{x:258,y:462,r:12}],
    pucks:[{x:92,y:393},{x:204,y:399},{x:304,y:387},{x:147,y:420},{x:251,y:423}],
    ai:{delayMin:1.44,delayMax:2.15,aimError:0.132,powerMin:436,powerMax:574},
    objective:{type:"clear",parTime:75,parShots:15}
  },
  {
    id:32,
    name:"Narrow Gate",
    gap:{c:170,w:128},
    bumpers:[{x:211,y:374,r:13},{x:137,y:437,r:12},{x:273,y:459,r:10}],
    pucks:[{x:88,y:397},{x:179,y:388},{x:317,y:388},{x:146,y:470},{x:243,y:447}],
    ai:{delayMin:1.43,delayMax:2.14,aimError:0.13,powerMin:437,powerMax:576},
    objective:{type:"clear",parTime:75,parShots:15}
  },
  {
    id:33,
    name:"Zig Line",
    gap:{c:230,w:127},
    bumpers:[{x:200,y:378,r:14},{x:139,y:452,r:10},{x:288,y:456,r:11}],
    pucks:[{x:128,y:369},{x:287,y:363},{x:206,y:428},{x:114,y:472},{x:305,y:484}],
    ai:{delayMin:1.42,delayMax:2.12,aimError:0.129,powerMin:438,powerMax:578},
    objective:{type:"clear",parTime:74,parShots:15}
  },
  {
    id:34,
    name:"Triple Guard",
    gap:{c:185,w:127},
    bumpers:[{x:189,y:382,r:12},{x:141,y:438,r:11},{x:266,y:453,r:12}],
    pucks:[{x:73,y:406},{x:155,y:379},{x:245,y:382},{x:331,y:415},{x:192,y:473}],
    ai:{delayMin:1.4,delayMax:2.1,aimError:0.127,powerMin:440,powerMax:579},
    objective:{type:"clear",parTime:74,parShots:15}
  },
  {
    id:35,
    name:"Soft Wall",
    gap:{c:215,w:126},
    bumpers:[{x:215,y:386,r:13},{x:143,y:453,r:12},{x:281,y:450,r:10}],
    pucks:[{x:103,y:353},{x:189,y:363},{x:304,y:356},{x:136,y:420},{x:251,y:438}],
    ai:{delayMin:1.39,delayMax:2.09,aimError:0.126,powerMin:441,powerMax:581},
    objective:{type:"clear",parTime:73,parShots:15}
  },
  {
    id:36,
    name:"Hard Angle",
    gap:{c:160,w:126},
    bumpers:[{x:204,y:390,r:14},{x:145,y:439,r:10},{x:259,y:447,r:11}],
    pucks:[{x:118,y:390},{x:278,y:390},{x:203,y:350},{x:88,y:460},{x:303,y:460}],
    ai:{delayMin:1.38,delayMax:2.08,aimError:0.124,powerMin:442,powerMax:583},
    objective:{type:"clear",parTime:73,parShots:15}
  },
  {
    id:37,
    name:"Cross Gate",
    gap:{c:240,w:125},
    bumpers:[{x:193,y:394,r:12},{x:147,y:454,r:11},{x:274,y:444,r:12}],
    pucks:[{x:68,y:393},{x:217,y:418},{x:332,y:390},{x:115,y:464},{x:277,y:478}],
    ai:{delayMin:1.37,delayMax:2.06,aimError:0.122,powerMin:443,powerMax:585},
    objective:{type:"clear",parTime:72,parShots:15}
  },
  {
    id:38,
    name:"Pin Dodge",
    gap:{c:200,w:125},
    bumpers:[{x:182,y:369,r:13},{x:112,y:440,r:12},{x:252,y:441,r:10}],
    pucks:[{x:118,y:370},{x:192,y:447},{x:291,y:364},{x:160,y:496},{x:244,y:493}],
    ai:{delayMin:1.36,delayMax:2.04,aimError:0.121,powerMin:444,powerMax:587},
    objective:{type:"clear",parTime:72,parShots:15}
  },
  {
    id:39,
    name:"Bumper Field",
    gap:{c:175,w:124},
    bumpers:[{x:208,y:373,r:14},{x:114,y:455,r:10},{x:267,y:438,r:11}],
    pucks:[{x:88,y:432},{x:173,y:383},{x:243,y:366},{x:299,y:428},{x:207,y:495}],
    ai:{delayMin:1.34,delayMax:2.03,aimError:0.119,powerMin:446,powerMax:588},
    objective:{type:"clear",parTime:71,parShots:15}
  },
  {
    id:40,
    name:"Midway",
    gap:{c:225,w:124},
    bumpers:[{x:197,y:377,r:12},{x:116,y:441,r:11},{x:282,y:464,r:12}],
    pucks:[{x:208,y:350},{x:121,y:403},{x:279,y:418},{x:77,y:477},{x:315,y:471}],
    ai:{delayMin:1.33,delayMax:2.02,aimError:0.118,powerMin:447,powerMax:590},
    objective:{type:"clear",parTime:71,parShots:15}
  },
  {
    id:41,
    name:"Tight Pair",
    gap:{c:185,w:123},
    bumpers:[{x:186,y:381,r:13},{x:118,y:456,r:12},{x:260,y:461,r:10}],
    pucks:[{x:92,y:384},{x:213,y:404},{x:294,y:390},{x:155,y:435},{x:255,y:429}],
    ai:{delayMin:1.32,delayMax:2,aimError:0.116,powerMin:448,powerMax:592},
    objective:{type:"clear",parTime:70,parShots:14}
  },
  {
    id:42,
    name:"Off Center",
    gap:{c:185,w:122},
    bumpers:[{x:212,y:385,r:14},{x:120,y:442,r:10},{x:275,y:458,r:11}],
    pucks:[{x:88,y:388},{x:199,y:352},{x:307,y:391},{x:150,y:453},{x:248,y:438}],
    ai:{delayMin:1.31,delayMax:1.99,aimError:0.114,powerMin:449,powerMax:594},
    objective:{type:"clear",parTime:70,parShots:14}
  },
  {
    id:43,
    name:"High Pins",
    gap:{c:215,w:122},
    bumpers:[{x:201,y:389,r:12},{x:122,y:457,r:11},{x:253,y:455,r:12}],
    pucks:[{x:128,y:360},{x:282,y:360},{x:193,y:422},{x:89,y:461},{x:299,y:460}],
    ai:{delayMin:1.3,delayMax:1.97,aimError:0.113,powerMin:450,powerMax:596},
    objective:{type:"clear",parTime:69,parShots:14}
  },
  {
    id:44,
    name:"Low Pins",
    gap:{c:200,w:121},
    bumpers:[{x:190,y:393,r:13},{x:124,y:443,r:12},{x:268,y:452,r:10}],
    pucks:[{x:73,y:418},{x:154,y:376},{x:235,y:385},{x:316,y:403},{x:197,y:467}],
    ai:{delayMin:1.28,delayMax:1.96,aimError:0.111,powerMin:452,powerMax:597},
    objective:{type:"clear",parTime:69,parShots:14}
  },
  {
    id:45,
    name:"Split Posts",
    gap:{c:200,w:121},
    bumpers:[{x:216,y:368,r:14},{x:126,y:458,r:10},{x:283,y:449,r:11}],
    pucks:[{x:103,y:365},{x:188,y:350},{x:294,y:359},{x:152,y:436},{x:256,y:430}],
    ai:{delayMin:1.27,delayMax:1.94,aimError:0.11,powerMin:453,powerMax:599},
    objective:{type:"clear",parTime:68,parShots:14}
  },
  {
    id:46,
    name:"Needle Gap",
    gap:{c:175,w:120},
    bumpers:[{x:205,y:372,r:12},{x:128,y:444,r:11},{x:261,y:446,r:12}],
    pucks:[{x:118,y:402},{x:273,y:408},{x:183,y:350},{x:98,y:469},{x:308,y:475}],
    ai:{delayMin:1.26,delayMax:1.93,aimError:0.108,powerMin:454,powerMax:601},
    objective:{type:"clear",parTime:68,parShots:14}
  },
  {
    id:47,
    name:"Ricochet",
    gap:{c:225,w:120},
    bumpers:[{x:194,y:376,r:13},{x:130,y:459,r:12},{x:276,y:443,r:10}],
    pucks:[{x:68,y:384},{x:196,y:411},{x:322,y:393},{x:103,y:479},{x:285,y:474}],
    ai:{delayMin:1.25,delayMax:1.91,aimError:0.106,powerMin:455,powerMax:603},
    objective:{type:"clear",parTime:67,parShots:14}
  },
  {
    id:48,
    name:"Squeeze Play",
    gap:{c:215,w:119},
    bumpers:[{x:183,y:380,r:14},{x:132,y:445,r:10},{x:254,y:440,r:11}],
    pucks:[{x:118,y:361},{x:212,y:444},{x:281,y:367},{x:145,y:505},{x:249,y:505}],
    ai:{delayMin:1.24,delayMax:1.9,aimError:0.105,powerMin:456,powerMax:605},
    objective:{type:"clear",parTime:67,parShots:14}
  },
  {
    id:49,
    name:"Four Pins",
    gap:{c:160,w:119},
    bumpers:[{x:209,y:384,r:12},{x:134,y:460,r:11},{x:269,y:437,r:12}],
    pucks:[{x:88,y:423},{x:169,y:380},{x:235,y:363},{x:306,y:438},{x:212,y:489}],
    ai:{delayMin:1.22,delayMax:1.88,aimError:0.103,powerMin:458,powerMax:606},
    objective:{type:"clear",parTime:66,parShots:14}
  },
  {
    id:50,
    name:"Half Century",
    gap:{c:240,w:118},
    bumpers:[{x:198,y:388,r:13},{x:136,y:446,r:12},{x:284,y:463,r:10}],
    pucks:[{x:203,y:350},{x:116,y:400},{x:269,y:400},{x:87,y:465},{x:320,y:465}],
    ai:{delayMin:1.21,delayMax:1.87,aimError:0.102,powerMin:459,powerMax:608},
    objective:{type:"clear",parTime:66,parShots:14}
  },
  {
    id:51,
    name:"Pin Maze",
    gap:{c:225,w:118},
    bumpers:[{x:107,y:402,r:13},{x:288,y:401,r:11},{x:162,y:465,r:12},{x:243,y:464,r:13}],
    pucks:[{x:75,y:389},{x:188,y:384},{x:273,y:371},{x:140,y:423},{x:236,y:430}],
    ai:{delayMin:1.2,delayMax:1.85,aimError:0.1,powerMin:460,powerMax:610},
    objective:{type:"clear",parTime:65,parShots:13}
  },
  {
    id:52,
    name:"Narrow Drift",
    gap:{c:195,w:117},
    bumpers:[{x:133,y:377,r:11},{x:290,y:387,r:12},{x:177,y:462,r:13},{x:264,y:463,r:11}],
    pucks:[{x:88,y:400},{x:205,y:377},{x:323,y:394},{x:134,y:441},{x:260,y:430}],
    ai:{delayMin:1.19,delayMax:1.83,aimError:0.098,powerMin:461,powerMax:612},
    objective:{type:"clear",parTime:65,parShots:13}
  },
  {
    id:53,
    name:"Offset Maze",
    gap:{c:205,w:116},
    bumpers:[{x:122,y:381,r:12},{x:292,y:402,r:13},{x:155,y:459,r:11},{x:225,y:451,r:12}],
    pucks:[{x:141,y:353},{x:273,y:372},{x:211,y:413},{x:110,y:469},{x:279,y:475}],
    ai:{delayMin:1.18,delayMax:1.82,aimError:0.097,powerMin:462,powerMax:614},
    objective:{type:"clear",parTime:64,parShots:13}
  },
  {
    id:54,
    name:"Bumper Cross",
    gap:{c:160,w:116},
    bumpers:[{x:111,y:385,r:13},{x:294,y:388,r:11},{x:170,y:456,r:12},{x:246,y:479,r:13}],
    pucks:[{x:73,y:409},{x:149,y:373},{x:250,y:388},{x:326,y:412},{x:204,y:461}],
    ai:{delayMin:1.16,delayMax:1.81,aimError:0.095,powerMin:464,powerMax:615},
    objective:{type:"clear",parTime:64,parShots:13}
  },
  {
    id:55,
    name:"Hard Gate",
    gap:{c:240,w:115},
    bumpers:[{x:137,y:389,r:11},{x:296,y:403,r:12},{x:185,y:453,r:13},{x:274,y:487,r:11}],
    pucks:[{x:103,y:356},{x:206,y:359},{x:309,y:362},{x:152,y:442},{x:240,y:448}],
    ai:{delayMin:1.15,delayMax:1.79,aimError:0.094,powerMin:465,powerMax:617},
    objective:{type:"clear",parTime:63,parShots:13}
  },
  {
    id:56,
    name:"Side Trap",
    gap:{c:185,w:115},
    bumpers:[{x:126,y:393,r:12},{x:298,y:389,r:13},{x:163,y:450,r:11},{x:235,y:446,r:12}],
    pucks:[{x:92,y:393},{x:267,y:405},{x:208,y:356},{x:83,y:478},{x:313,y:469}],
    ai:{delayMin:1.14,delayMax:1.78,aimError:0.092,powerMin:466,powerMax:619},
    objective:{type:"clear",parTime:63,parShots:13}
  },
  {
    id:57,
    name:"Center Trap",
    gap:{c:215,w:114},
    bumpers:[{x:115,y:397,r:13},{x:263,y:404,r:11},{x:178,y:447,r:12},{x:256,y:474,r:13}],
    pucks:[{x:68,y:375},{x:190,y:395},{x:337,y:375},{x:129,y:455},{x:265,y:440}],
    ai:{delayMin:1.13,delayMax:1.76,aimError:0.09,powerMin:467,powerMax:621},
    objective:{type:"clear",parTime:62,parShots:13}
  },
  {
    id:58,
    name:"Double Squeeze",
    gap:{c:175,w:114},
    bumpers:[{x:104,y:401,r:11},{x:265,y:390,r:12},{x:156,y:444,r:13},{x:247,y:482,r:11}],
    pucks:[{x:119,y:371},{x:207,y:441},{x:296,y:370},{x:155,y:493},{x:261,y:505}],
    ai:{delayMin:1.12,delayMax:1.75,aimError:0.089,powerMin:468,powerMax:623},
    objective:{type:"clear",parTime:62,parShots:13}
  },
  {
    id:59,
    name:"Pin Press",
    gap:{c:200,w:113},
    bumpers:[{x:130,y:376,r:12},{x:267,y:376,r:13},{x:171,y:441,r:11},{x:245,y:441,r:12}],
    pucks:[{x:88,y:435},{x:164,y:377},{x:232,y:373},{x:316,y:426},{x:192,y:483}],
    ai:{delayMin:1.1,delayMax:1.73,aimError:0.087,powerMin:470,powerMax:624},
    objective:{type:"clear",parTime:61,parShots:13}
  },
  {
    id:60,
    name:"Veteran",
    gap:{c:250,w:113},
    bumpers:[{x:119,y:380,r:13},{x:269,y:391,r:11},{x:186,y:467,r:12},{x:266,y:469,r:13}],
    pucks:[{x:203,y:357},{x:111,y:418},{x:295,y:412},{x:72,y:474},{x:325,y:480}],
    ai:{delayMin:1.09,delayMax:1.72,aimError:0.086,powerMin:471,powerMax:626},
    objective:{type:"clear",parTime:61,parShots:13}
  },
  {
    id:61,
    name:"Tough Lane",
    gap:{c:200,w:112},
    bumpers:[{x:108,y:384,r:11},{x:271,y:377,r:12},{x:164,y:464,r:13},{x:257,y:477,r:11}],
    pucks:[{x:76,y:390},{x:208,y:381},{x:299,y:396},{x:150,y:432},{x:241,y:426}],
    ai:{delayMin:1.08,delayMax:1.7,aimError:0.084,powerMin:472,powerMax:628},
    objective:{type:"clear",parTime:60,parShots:12}
  },
  {
    id:62,
    name:"Bumper Quad",
    gap:{c:170,w:111},
    bumpers:[{x:134,y:388,r:12},{x:273,y:392,r:13},{x:179,y:461,r:11},{x:248,y:485,r:12}],
    pucks:[{x:88,y:391},{x:200,y:374},{x:312,y:397},{x:144,y:450},{x:266,y:453}],
    ai:{delayMin:1.07,delayMax:1.69,aimError:0.082,powerMin:473,powerMax:630},
    objective:{type:"clear",parTime:60,parShots:12}
  },
  {
    id:63,
    name:"High Barrier",
    gap:{c:230,w:111},
    bumpers:[{x:123,y:392,r:13},{x:275,y:378,r:11},{x:157,y:458,r:12},{x:246,y:444,r:13}],
    pucks:[{x:129,y:358},{x:252,y:355},{x:201,y:416},{x:120,y:478},{x:284,y:469}],
    ai:{delayMin:1.06,delayMax:1.67,aimError:0.081,powerMin:474,powerMax:632},
    objective:{type:"clear",parTime:59,parShots:12}
  },
  {
    id:64,
    name:"Low Barrier",
    gap:{c:185,w:110},
    bumpers:[{x:112,y:396,r:11},{x:277,y:393,r:12},{x:172,y:455,r:13},{x:237,y:452,r:11}],
    pucks:[{x:73,y:400},{x:169,y:370},{x:240,y:370},{x:311,y:400},{x:204,y:455}],
    ai:{delayMin:1.04,delayMax:1.66,aimError:0.079,powerMin:476,powerMax:633},
    objective:{type:"clear",parTime:59,parShots:12}
  },
  {
    id:65,
    name:"Shifted Gate",
    gap:{c:215,w:110},
    bumpers:[{x:138,y:400,r:12},{x:279,y:379,r:13},{x:187,y:452,r:11},{x:258,y:480,r:12}],
    pucks:[{x:103,y:368},{x:201,y:356},{x:308,y:359},{x:147,y:433},{x:245,y:442}],
    ai:{delayMin:1.03,delayMax:1.64,aimError:0.078,powerMin:477,powerMax:635},
    objective:{type:"clear",parTime:58,parShots:12}
  },
  {
    id:66,
    name:"Pin Cluster",
    gap:{c:160,w:109},
    bumpers:[{x:127,y:404,r:13},{x:281,y:394,r:11},{x:135,y:469,r:12},{x:219,y:468,r:13}],
    pucks:[{x:92,y:408},{x:251,y:407},{x:198,y:359},{x:93,y:466},{x:318,y:463}],
    ai:{delayMin:1.02,delayMax:1.63,aimError:0.076,powerMin:478,powerMax:637},
    objective:{type:"clear",parTime:58,parShots:12}
  },
  {
    id:67,
    name:"Tight Squeeze",
    gap:{c:240,w:109},
    bumpers:[{x:116,y:379,r:11},{x:283,y:380,r:12},{x:180,y:446,r:13},{x:247,y:447,r:11}],
    pucks:[{x:68,y:387},{x:210,y:413},{x:327,y:378},{x:139,y:464},{x:268,y:472}],
    ai:{delayMin:1.01,delayMax:1.61,aimError:0.074,powerMin:479,powerMax:639},
    objective:{type:"clear",parTime:57,parShots:12}
  },
  {
    id:68,
    name:"Angle Test",
    gap:{c:200,w:108},
    bumpers:[{x:105,y:383,r:12},{x:285,y:395,r:13},{x:158,y:443,r:11},{x:238,y:455,r:12}],
    pucks:[{x:124,y:355},{x:202,y:438},{x:287,y:360},{x:140,y:502},{x:259,y:496}],
    ai:{delayMin:1,delayMax:1.6,aimError:0.073,powerMin:480,powerMax:641},
    objective:{type:"clear",parTime:57,parShots:12}
  },
  {
    id:69,
    name:"Cross Pins",
    gap:{c:175,w:108},
    bumpers:[{x:131,y:387,r:13},{x:287,y:381,r:11},{x:173,y:469,r:12},{x:259,y:483,r:13}],
    pucks:[{x:88,y:426},{x:163,y:372},{x:230,y:377},{x:301,y:435},{x:197,y:498}],
    ai:{delayMin:0.98,delayMax:1.58,aimError:0.071,powerMin:482,powerMax:642},
    objective:{type:"clear",parTime:56,parShots:12}
  },
  {
    id:70,
    name:"Pressure",
    gap:{c:225,w:107},
    bumpers:[{x:120,y:391,r:11},{x:289,y:396,r:12},{x:188,y:466,r:13},{x:250,y:462,r:11}],
    pucks:[{x:203,y:350},{x:134,y:421},{x:261,y:415},{x:82,y:483},{x:330,y:474}],
    ai:{delayMin:0.97,delayMax:1.57,aimError:0.07,powerMin:483,powerMax:644},
    objective:{type:"clear",parTime:56,parShots:12}
  },
  {
    id:71,
    name:"Sharp Aim",
    gap:{c:185,w:107},
    bumpers:[{x:109,y:395,r:12},{x:291,y:382,r:13},{x:166,y:463,r:11},{x:248,y:450,r:12}],
    pucks:[{x:85,y:371},{x:203,y:378},{x:275,y:351},{x:160,y:420},{x:246,y:416}],
    ai:{delayMin:0.96,delayMax:1.55,aimError:0.068,powerMin:484,powerMax:646},
    objective:{type:"clear",parTime:55,parShots:11}
  },
  {
    id:72,
    name:"Narrow Port",
    gap:{c:185,w:106},
    bumpers:[{x:135,y:399,r:13},{x:293,y:397,r:11},{x:181,y:460,r:12},{x:269,y:478,r:13}],
    pucks:[{x:88,y:403},{x:195,y:371},{x:324,y:407},{x:129,y:438},{x:271,y:443}],
    ai:{delayMin:0.95,delayMax:1.54,aimError:0.066,powerMin:485,powerMax:648},
    objective:{type:"clear",parTime:55,parShots:11}
  },
  {
    id:73,
    name:"Four Guards",
    gap:{c:215,w:105},
    bumpers:[{x:124,y:403,r:11},{x:295,y:383,r:12},{x:159,y:457,r:13},{x:230,y:466,r:11}],
    pucks:[{x:129,y:370},{x:286,y:350},{x:191,y:419},{x:105,y:466},{x:289,y:463}],
    ai:{delayMin:0.94,delayMax:1.52,aimError:0.065,powerMin:486,powerMax:650},
    objective:{type:"clear",parTime:54,parShots:11}
  },
  {
    id:74,
    name:"Pin Net",
    gap:{c:200,w:105},
    bumpers:[{x:113,y:378,r:12},{x:297,y:398,r:13},{x:174,y:454,r:11},{x:251,y:465,r:12}],
    pucks:[{x:73,y:412},{x:164,y:388},{x:230,y:373},{x:329,y:413},{x:212,y:470}],
    ai:{delayMin:0.92,delayMax:1.51,aimError:0.063,powerMin:488,powerMax:651},
    objective:{type:"clear",parTime:54,parShots:11}
  },
  {
    id:75,
    name:"Offset Net",
    gap:{c:200,w:104},
    bumpers:[{x:102,y:382,r:13},{x:262,y:384,r:11},{x:152,y:451,r:12},{x:242,y:473,r:13}],
    pucks:[{x:104,y:350},{x:196,y:353},{x:290,y:367},{x:169,y:421},{x:250,y:436}],
    ai:{delayMin:0.91,delayMax:1.49,aimError:0.062,powerMin:489,powerMax:653},
    objective:{type:"clear",parTime:53,parShots:11}
  },
  {
    id:76,
    name:"Five Pins",
    gap:{c:175,w:104},
    bumpers:[{x:208,y:366,r:12},{x:104,y:429,r:11},{x:277,y:413,r:12},{x:170,y:486,r:10},{x:256,y:490,r:11}],
    pucks:[{x:118,y:396},{x:250,y:393},{x:175,y:359},{x:78,y:475},{x:298,y:478}],
    ai:{delayMin:0.9,delayMax:1.48,aimError:0.06,powerMin:490,powerMax:655},
    objective:{type:"clear",parTime:53,parShots:11}
  },
  {
    id:77,
    name:"Hard Squeeze",
    gap:{c:225,w:103},
    bumpers:[{x:197,y:370,r:13},{x:106,y:415,r:12},{x:292,y:410,r:10},{x:161,y:494,r:11},{x:230,y:489,r:12}],
    pucks:[{x:68,y:378},{x:205,y:410},{x:342,y:381},{x:124,y:473},{x:271,y:464}],
    ai:{delayMin:0.89,delayMax:1.46,aimError:0.058,powerMin:491,powerMax:657},
    objective:{type:"clear",parTime:52,parShots:11}
  },
  {
    id:78,
    name:"Center Siege",
    gap:{c:215,w:103},
    bumpers:[{x:186,y:374,r:14},{x:108,y:430,r:10},{x:270,y:407,r:11},{x:122,y:493,r:12},{x:234,y:479,r:10}],
    pucks:[{x:118,y:355},{x:197,y:435},{x:301,y:355},{x:156,y:489},{x:248,y:505}],
    ai:{delayMin:0.88,delayMax:1.45,aimError:0.057,powerMin:492,powerMax:659},
    objective:{type:"clear",parTime:52,parShots:11}
  },
  {
    id:79,
    name:"Side Siege",
    gap:{c:160,w:102},
    bumpers:[{x:212,y:378,r:12},{x:110,y:416,r:11},{x:285,y:433,r:12},{x:143,y:481,r:10},{x:268,y:489,r:11}],
    pucks:[{x:87,y:439},{x:154,y:371},{x:246,y:380},{x:317,y:421},{x:202,y:492}],
    ai:{delayMin:0.86,delayMax:1.43,aimError:0.055,powerMin:494,powerMax:660},
    objective:{type:"clear",parTime:51,parShots:11}
  },
  {
    id:80,
    name:"Final Prep",
    gap:{c:240,w:102},
    bumpers:[{x:201,y:382,r:13},{x:112,y:431,r:12},{x:263,y:430,r:10},{x:171,y:489,r:11},{x:272,y:500,r:12}],
    pucks:[{x:204,y:350},{x:132,y:404},{x:289,y:409},{x:92,y:471},{x:310,y:468}],
    ai:{delayMin:0.85,delayMax:1.42,aimError:0.054,powerMin:495,powerMax:662},
    objective:{type:"clear",parTime:51,parShots:11}
  },
  {
    id:81,
    name:"Elite Gate",
    gap:{c:175,w:101},
    bumpers:[{x:190,y:357,r:14},{x:114,y:417,r:10},{x:278,y:427,r:11},{x:162,y:468,r:12},{x:276,y:498,r:10}],
    pucks:[{x:92,y:390},{x:198,y:396},{x:304,y:381},{x:145,y:429},{x:246,y:436}],
    ai:{delayMin:0.84,delayMax:1.4,aimError:0.052,powerMin:496,powerMax:664},
    objective:{type:"clear",parTime:50,parShots:10}
  },
  {
    id:82,
    name:"Pin Storm",
    gap:{c:145,w:100},
    bumpers:[{x:216,y:361,r:12},{x:116,y:432,r:11},{x:293,y:424,r:12},{x:123,y:496,r:10},{x:280,y:488,r:11}],
    pucks:[{x:88,y:394},{x:183,y:370},{x:319,y:402},{x:144,y:450},{x:251,y:441}],
    ai:{delayMin:0.83,delayMax:1.39,aimError:0.05,powerMin:497,powerMax:666},
    objective:{type:"clear",parTime:50,parShots:10}
  },
  {
    id:83,
    name:"Narrow Storm",
    gap:{c:255,w:100},
    bumpers:[{x:205,y:365,r:13},{x:118,y:418,r:12},{x:271,y:421,r:10},{x:144,y:484,r:11},{x:254,y:487,r:12}],
    pucks:[{x:128,y:366},{x:287,y:369},{x:206,y:422},{x:112,y:474},{x:294,y:478}],
    ai:{delayMin:0.82,delayMax:1.37,aimError:0.049,powerMin:498,powerMax:668},
    objective:{type:"clear",parTime:49,parShots:10}
  },
  {
    id:84,
    name:"Bumper Storm",
    gap:{c:210,w:99},
    bumpers:[{x:194,y:369,r:14},{x:120,y:433,r:10},{x:286,y:418,r:11},{x:172,y:492,r:12},{x:258,y:477,r:10}],
    pucks:[{x:73,y:403},{x:159,y:385},{x:245,y:376},{x:331,y:418},{x:192,y:464}],
    ai:{delayMin:0.8,delayMax:1.36,aimError:0.047,powerMin:500,powerMax:669},
    objective:{type:"clear",parTime:49,parShots:10}
  },
  {
    id:85,
    name:"Cross Storm",
    gap:{c:190,w:99},
    bumpers:[{x:183,y:373,r:12},{x:122,y:419,r:11},{x:264,y:415,r:12},{x:163,y:471,r:10},{x:225,y:467,r:11}],
    pucks:[{x:103,y:350},{x:198,y:350},{x:304,y:350},{x:151,y:435},{x:248,y:444}],
    ai:{delayMin:0.79,delayMax:1.34,aimError:0.046,powerMin:501,powerMax:671},
    objective:{type:"clear",parTime:48,parShots:10}
  },
  {
    id:86,
    name:"Offset Storm",
    gap:{c:135,w:98},
    bumpers:[{x:209,y:377,r:13},{x:124,y:434,r:12},{x:279,y:412,r:10},{x:124,y:499,r:11},{x:229,y:486,r:12}],
    pucks:[{x:116,y:401},{x:277,y:380},{x:191,y:350},{x:88,y:463},{x:303,y:472}],
    ai:{delayMin:0.78,delayMax:1.33,aimError:0.044,powerMin:502,powerMax:673},
    objective:{type:"clear",parTime:48,parShots:10}
  },
  {
    id:87,
    name:"Precision",
    gap:{c:265,w:98},
    bumpers:[{x:198,y:381,r:14},{x:126,y:420,r:10},{x:294,y:409,r:11},{x:145,y:487,r:12},{x:233,y:476,r:10}],
    pucks:[{x:68,y:390},{x:201,y:417},{x:332,y:384},{x:132,y:456},{x:276,y:458}],
    ai:{delayMin:0.77,delayMax:1.31,aimError:0.042,powerMin:503,powerMax:675},
    objective:{type:"clear",parTime:47,parShots:10}
  },
  {
    id:88,
    name:"Master Aim",
    gap:{c:225,w:97},
    bumpers:[{x:187,y:356,r:12},{x:128,y:406,r:11},{x:272,y:406,r:12},{x:173,y:466,r:10},{x:237,y:466,r:11}],
    pucks:[{x:118,y:367},{x:199,y:448},{x:291,y:358},{x:160,y:499},{x:244,y:505}],
    ai:{delayMin:0.76,delayMax:1.3,aimError:0.041,powerMin:504,powerMax:677},
    objective:{type:"clear",parTime:47,parShots:10}
  },
  {
    id:89,
    name:"Iron Gate",
    gap:{c:150,w:97},
    bumpers:[{x:213,y:360,r:13},{x:130,y:421,r:12},{x:287,y:432,r:10},{x:134,y:494,r:11},{x:241,y:485,r:12}],
    pucks:[{x:88,y:429},{x:174,y:368},{x:237,y:385},{x:319,y:432},{x:207,y:486}],
    ai:{delayMin:0.74,delayMax:1.28,aimError:0.039,powerMin:506,powerMax:678},
    objective:{type:"clear",parTime:46,parShots:10}
  },
  {
    id:90,
    name:"Gauntlet",
    gap:{c:200,w:96},
    bumpers:[{x:202,y:364,r:14},{x:132,y:407,r:10},{x:265,y:429,r:11},{x:155,y:482,r:12},{x:275,y:495,r:10}],
    pucks:[{x:210,y:350},{x:101,y:413},{x:286,y:404},{x:77,y:480},{x:315,y:483}],
    ai:{delayMin:0.73,delayMax:1.27,aimError:0.038,powerMin:507,powerMax:680},
    objective:{type:"clear",parTime:46,parShots:10}
  },
  {
    id:91,
    name:"Grand Pin",
    gap:{c:200,w:96},
    bumpers:[{x:191,y:368,r:12},{x:134,y:422,r:11},{x:280,y:426,r:12},{x:146,y:490,r:10},{x:249,y:494,r:11}],
    pucks:[{x:92,y:381},{x:194,y:402},{x:294,y:384},{x:160,y:442},{x:246,y:430}],
    ai:{delayMin:0.72,delayMax:1.25,aimError:0.036,powerMin:508,powerMax:682},
    objective:{type:"clear",parTime:45,parShots:9}
  },
  {
    id:92,
    name:"Twin Siege",
    gap:{c:170,w:95},
    bumpers:[{x:217,y:372,r:13},{x:136,y:408,r:12},{x:295,y:423,r:10},{x:174,y:469,r:11},{x:253,y:484,r:12}],
    pucks:[{x:88,y:385},{x:191,y:350},{x:307,y:385},{x:151,y:439},{x:256,y:435}],
    ai:{delayMin:0.71,delayMax:1.24,aimError:0.034,powerMin:509,powerMax:684},
    objective:{type:"clear",parTime:45,parShots:9}
  },
  {
    id:93,
    name:"Tight Core",
    gap:{c:230,w:94},
    bumpers:[{x:206,y:376,r:14},{x:138,y:423,r:10},{x:273,y:420,r:11},{x:135,y:497,r:12},{x:287,y:494,r:10}],
    pucks:[{x:128,y:378},{x:282,y:366},{x:196,y:425},{x:100,y:463},{x:302,y:466}],
    ai:{delayMin:0.7,delayMax:1.22,aimError:0.033,powerMin:510,powerMax:686},
    objective:{type:"clear",parTime:44,parShots:9}
  },
  {
    id:94,
    name:"Bumper Web",
    gap:{c:185,w:94},
    bumpers:[{x:195,y:380,r:12},{x:103,y:409,r:11},{x:288,y:417,r:12},{x:156,y:485,r:10},{x:224,y:493,r:11}],
    pucks:[{x:71,y:415},{x:154,y:382},{x:235,y:379},{x:320,y:405},{x:197,y:458}],
    ai:{delayMin:0.68,delayMax:1.21,aimError:0.031,powerMin:512,powerMax:687},
    objective:{type:"clear",parTime:44,parShots:9}
  },
  {
    id:95,
    name:"Last Drift",
    gap:{c:215,w:93},
    bumpers:[{x:184,y:384,r:13},{x:105,y:424,r:12},{x:266,y:414,r:10},{x:147,y:493,r:11},{x:228,y:483,r:12}],
    pucks:[{x:103,y:362},{x:214,y:366},{x:294,y:353},{x:152,y:439},{x:260,y:445}],
    ai:{delayMin:0.67,delayMax:1.19,aimError:0.03,powerMin:513,powerMax:689},
    objective:{type:"clear",parTime:43,parShots:9}
  },
  {
    id:96,
    name:"Final Gate",
    gap:{c:160,w:93},
    bumpers:[{x:210,y:359,r:14},{x:107,y:410,r:10},{x:281,y:411,r:11},{x:175,y:472,r:12},{x:262,y:493,r:10}],
    pucks:[{x:130,y:387},{x:268,y:381},{x:178,y:376},{x:98,y:472},{x:308,y:466}],
    ai:{delayMin:0.66,delayMax:1.18,aimError:0.028,powerMin:514,powerMax:691},
    objective:{type:"clear",parTime:43,parShots:9}
  },
  {
    id:97,
    name:"Needle Port",
    gap:{c:240,w:92},
    bumpers:[{x:199,y:363,r:12},{x:109,y:425,r:11},{x:296,y:408,r:12},{x:166,y:480,r:10},{x:236,y:492,r:11}],
    pucks:[{x:68,y:381},{x:195,y:404},{x:322,y:387},{x:119,y:470},{x:281,y:473}],
    ai:{delayMin:0.65,delayMax:1.16,aimError:0.026,powerMin:515,powerMax:693},
    objective:{type:"clear",parTime:42,parShots:9}
  },
  {
    id:98,
    name:"Grand Squeeze",
    gap:{c:200,w:92},
    bumpers:[{x:188,y:367,r:13},{x:111,y:411,r:12},{x:274,y:434,r:10},{x:157,y:488,r:11},{x:270,y:500,r:12}],
    pucks:[{x:118,y:358},{x:212,y:450},{x:281,y:361},{x:132,y:505},{x:236,y:498}],
    ai:{delayMin:0.64,delayMax:1.15,aimError:0.025,powerMin:516,powerMax:695},
    objective:{type:"clear",parTime:42,parShots:9}
  },
  {
    id:99,
    name:"Puck Master",
    gap:{c:175,w:91},
    bumpers:[{x:214,y:371,r:14},{x:113,y:426,r:10},{x:289,y:431,r:11},{x:118,y:487,r:12},{x:274,y:492,r:10}],
    pucks:[{x:82,y:419},{x:169,y:365},{x:246,y:354},{x:317,y:413},{x:212,y:480}],
    ai:{delayMin:0.62,delayMax:1.13,aimError:0.023,powerMin:518,powerMax:696},
    objective:{type:"clear",parTime:41,parShots:9}
  },
  {
    id:100,
    name:"Champion",
    gap:{c:225,w:91},
    bumpers:[{x:203,y:375,r:12},{x:115,y:412,r:11},{x:267,y:428,r:12},{x:176,y:475,r:10},{x:248,y:491,r:11}],
    pucks:[{x:203,y:350},{x:120,y:379},{x:272,y:394},{x:87,y:468},{x:320,y:477}],
    ai:{delayMin:0.61,delayMax:1.12,aimError:0.022,powerMin:519,powerMax:698},
    objective:{type:"clear",parTime:41,parShots:9}
  }
];

function toLevel(entry: LegacyLevel): SlingPuckLevelData {
  return {
    name: entry.name,
    gap: { ...entry.gap },
    bumpers: entry.bumpers.map((bumper) => ({ ...bumper })),
    pucks: entry.pucks.map((puck) => ({ ...puck })),
    ai: { ...entry.ai },
    objective: { ...entry.objective },
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

/**
 * Legacy endless generator, ported 1:1. The default seed is derived from the
 * level number, so level 101+ is always the same layout; passing a seed
 * reproduces the legacy "reroll" path used by the New-level button.
 */
export function generateEndless(index: number, seedOverride?: number): SlingPuckLevelData {
  const n = Math.max(101, Math.floor(index));
  const seed = seedOverride === undefined ? (n * 1103515245 + 12345) >>> 0 : seedOverride >>> 0;
  const random = mulberry32(seed);

  const gapW = clamp(96 - Math.min(18, (n - 101) * 0.25), 78, 96) + random() * 6;
  const cMin = ARENA_LEFT + 46 + gapW / 2;
  const cMax = ARENA_RIGHT - 46 - gapW / 2;
  const gapC = Math.round(cMin + random() * (cMax - cMin));

  const bumpers: Bumper[] = [];
  const bumperCount = Math.min(5, 3 + Math.floor((n - 101) / 25));
  for (let i = 0; i < bumperCount; i += 1) {
    let placed = false;
    for (let attempt = 0; attempt < 60 && !placed; attempt += 1) {
      const r = 10 + random() * 5;
      const x = ARENA_LEFT + 34 + random() * (ARENA_RIGHT - ARENA_LEFT - 68);
      const y = WALL_BOTTOM + 56 + random() * (ARENA_BOTTOM - 40 - (WALL_BOTTOM + 56));
      if (x < ARENA_LEFT + r + 26 || x > ARENA_RIGHT - r - 26) continue;
      if (y > ARENA_BOTTOM - r - 30) continue;
      if (bumpers.some((other) => Math.hypot(other.x - x, other.y - y) < other.r + r + 48)) continue;
      bumpers.push({ x: Math.round(x), y: Math.round(y), r: Math.round(r) });
      placed = true;
    }
  }

  const pucks: { x: number; y: number }[] = [];
  const targets = [
    { x: gapC - gapW / 2 + 18, y: WALL_MID },
    { x: gapC, y: WALL_MID },
    { x: gapC + gapW / 2 - 18, y: WALL_MID },
  ];
  const testBumpers: Bumper[] = [];
  for (const bumper of bumpers) {
    testBumpers.push({ ...bumper });
    testBumpers.push({ x: BOARD_WIDTH - bumper.x, y: BOARD_HEIGHT - bumper.y, r: bumper.r });
  }
  let fails = 0;
  while (pucks.length < PUCKS_PER_SIDE && fails < 500) {
    fails += 1;
    const x = ARENA_LEFT + 30 + random() * (ARENA_RIGHT - ARENA_LEFT - 60);
    const y = WALL_BOTTOM + 70 + random() * (ARENA_BOTTOM - 46 - (WALL_BOTTOM + 70));
    if (pucks.some((puck) => Math.hypot(puck.x - x, puck.y - y) < PUCK_RADIUS * 2.8)) continue;
    if (testBumpers.some((bumper) => Math.hypot(bumper.x - x, bumper.y - y) < bumper.r + PUCK_RADIUS + 10)) {
      continue;
    }
    if (!targets.some((target) => lineClear(x, y, target.x, target.y, testBumpers, PUCK_RADIUS + 2))) {
      continue;
    }
    pucks.push({ x: Math.round(x), y: Math.round(y) });
  }

  const safe = [
    { x: 104, y: 388 },
    { x: 200, y: 388 },
    { x: 296, y: 388 },
    { x: 152, y: 430 },
    { x: 248, y: 430 },
  ];
  const chosen = pucks.length === PUCKS_PER_SIDE ? pucks : safe;
  const ai: AiParams = {
    delayMin: Number(Math.max(0.45, 0.75 - (n - 101) * 0.003).toFixed(2)),
    delayMax: Number(Math.max(0.8, 1.2 - (n - 101) * 0.004).toFixed(2)),
    aimError: Number(Math.max(0.012, 0.03 - (n - 101) * 0.0002).toFixed(3)),
    powerMin: 500,
    powerMax: 700,
  };

  return {
    name: `Endless ${n - 100}`,
    gap: { c: gapC, w: Math.round(gapW) },
    bumpers,
    pucks: chosen.map((puck) => ({ x: puck.x, y: puck.y })),
    ai,
    objective: { type: "clear", parTime: 20, parShots: 6 },
  };
}

export const slingPuckCampaign: LevelCampaign<SlingPuckLevelData> = {
  gameId: "sling-puck",
  levels: staticLevels("sling-puck", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `sling-puck-${index}`,
      index,
      difficulty: 10,
      data: generateEndless(index),
    };
  },
};

export function levelConfig(index: number): SlingPuckLevelData {
  return getLevel(slingPuckCampaign, index).data;
}

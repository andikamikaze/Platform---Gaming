/*
 * Campaign data for mob-control. Levels 1-100 are the legacy handcrafted
 * campaign table from Gaming/mob-control.js (verbatim, extracted
 * programmatically); 101+ is the legacy deterministic endless generator
 * (seeded RNG, reference-player solvability check, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  FIRE_INT,
  type GateOp,
  type LevelMods,
  type MobLevel,
  type SimConfig,
  isSolvable,
  rng,
  shuffle,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

type LegacyGate = readonly [GateOp, number, number, number, number];

interface LegacyLevel {
  id: number;
  name: string;
  hp: number;
  turretEvery: number;
  skill: number;
  botFire: number;
  first: 0 | 1;
  seed: number;
  gates: readonly LegacyGate[];
  mods?: LevelMods;
}

/* Ported from Gaming/mob-control.js (100 handcrafted levels), with one
 * rebalance: troops now fight each other, which makes an opening head start
 * decisive (every first: 1 level was unwinnable for the reference player),
 * so no level gives the bot the opening anymore - first is 0 throughout. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  {id:1,name:"First Push",hp:200,turretEvery:2.6,skill:0.22,botFire:0.62,first:0,seed:1301,gates:[["x2",80,14,0.25,0],["add5",200,16,-0.22,2.1],["x2",320,12,0.2,4.2]],mods:{opening:4}},
  {id:2,name:"Sliding Lanes",hp:206,turretEvery:2.55,skill:0.23,botFire:0.61,first:0,seed:1373,gates:[["add5",78,15,-0.24,1.1],["x2",198,14,0.2,3.2],["x2",318,16,-0.26,5.1]]},
  {id:3,name:"Twin Multipliers",hp:212,turretEvery:2.5,skill:0.24,botFire:0.6,first:0,seed:1447,gates:[["x2",82,13,0.28,0.6],["x2",202,15,-0.2,2.8],["add5",322,14,0.24,5.4]]},
  {id:4,name:"Hold the Line",hp:218,turretEvery:2.45,skill:0.25,botFire:0.59,first:0,seed:1511,gates:[["x2",80,14,0.25,0],["add5",200,16,-0.22,2.1],["x2",320,12,0.2,4.2]]},
  {id:5,name:"Extra Champion",hp:224,turretEvery:2.4,skill:0.26,botFire:0.58,first:0,seed:1583,gates:[["add5",78,15,-0.24,1.1],["x2",198,14,0.2,3.2],["x2",318,16,-0.26,5.1]],mods:{champLeft:4}},
  {id:6,name:"Narrow Gap",hp:230,turretEvery:2.35,skill:0.27,botFire:0.57,first:0,seed:1657,gates:[["x2",82,13,0.28,0.6],["x2",202,15,-0.2,2.8],["add5",322,14,0.24,5.4]]},
  {id:7,name:"Fast Hands",hp:236,turretEvery:2.3,skill:0.28,botFire:0.56,first:0,seed:1721,gates:[["x3",80,14,-0.24,0.9],["add5",200,16,0.22,3],["x2",320,13,-0.2,5.2]]},
  {id:8,name:"Birth Rush",hp:242,turretEvery:2.25,skill:0.29,botFire:0.55,first:0,seed:1789,gates:[["x2",80,16,0.22,0],["add10",200,14,-0.26,2.4],["x2",320,15,0.18,4.8]]},
  {id:9,name:"Double Trouble",hp:248,turretEvery:2.2,skill:0.3,botFire:0.54,first:0,seed:1861,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:10,name:"First Wall",hp:258,turretEvery:2.15,skill:0.31,botFire:0.52,first:0,seed:1933,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]],mods:{opening:4}},
  {id:11,name:"Triple Threat",hp:270,turretEvery:2.1,skill:0.32,botFire:0.51,first:0,seed:2011,gates:[["x2",80,16,0.22,0],["add10",200,14,-0.26,2.4],["x2",320,15,0.18,4.8]]},
  {id:12,name:"Eat the Weak",hp:282,turretEvery:2.05,skill:0.33,botFire:0.5,first:0,seed:2083,gates:[["x3",80,14,-0.24,0.9],["add5",200,16,0.22,3],["x2",320,13,-0.2,5.2]]},
  {id:13,name:"Swing Shift",hp:294,turretEvery:2,skill:0.34,botFire:0.49,first:0,seed:2153,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:14,name:"Cross Stream",hp:306,turretEvery:1.96,skill:0.35,botFire:0.48,first:0,seed:2221,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:15,name:"Champion Drill",hp:318,turretEvery:1.92,skill:0.36,botFire:0.47,first:0,seed:2297,gates:[["x3",80,14,-0.24,0.9],["add5",200,16,0.22,3],["x2",320,13,-0.2,5.2]],mods:{playerFire:0.27}},
  {id:16,name:"Quick Gates",hp:330,turretEvery:1.88,skill:0.37,botFire:0.46,first:0,seed:2371,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:17,name:"Heavy Base",hp:342,turretEvery:1.84,skill:0.38,botFire:0.45,first:0,seed:2447,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:18,name:"Split Focus",hp:354,turretEvery:1.8,skill:0.39,botFire:0.44,first:0,seed:2521,gates:[["add10",78,14,0.24,0.8],["x3",198,15,-0.22,3.1],["x2",318,14,0.2,5.5]]},
  {id:19,name:"Pressure Cooker",hp:366,turretEvery:1.76,skill:0.4,botFire:0.43,first:0,seed:2593,gates:[["x3",80,15,-0.22,0.4],["add10",200,14,0.26,2.9],["sub3",320,16,-0.2,5.3]]},
  {id:20,name:"Hungry Gate",hp:384,turretEvery:1.72,skill:0.41,botFire:0.42,first:0,seed:2663,gates:[["x3",80,15,-0.22,0.4],["add10",200,14,0.26,2.9],["sub3",320,16,-0.2,5.3]],mods:{sudden:120}},
  {id:21,name:"Gauntlet I",hp:396,turretEvery:1.7,skill:0.42,botFire:0.42,first:0,seed:2741,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:22,name:"Gauntlet II",hp:408,turretEvery:1.68,skill:0.43,botFire:0.41,first:0,seed:2819,gates:[["x3",78,15,0.22,1],["add10",198,14,-0.24,3.3],["x2",318,16,0.2,5.7]]},
  {id:23,name:"Gauntlet III",hp:420,turretEvery:1.66,skill:0.44,botFire:0.41,first:0,seed:2897,gates:[["x2",80,13,0.3,0.2],["x3",200,15,-0.28,2.5],["add10",320,14,0.26,5]]},
  {id:24,name:"Gauntlet IV",hp:432,turretEvery:1.64,skill:0.45,botFire:0.4,first:0,seed:2971,gates:[["add10",78,14,0.24,0.8],["x3",198,15,-0.22,3.1],["x2",318,14,0.2,5.5]]},
  {id:25,name:"Short Bench",hp:444,turretEvery:1.62,skill:0.46,botFire:0.4,first:0,seed:3049,gates:[["x3",78,15,0.22,1],["add10",198,14,-0.24,3.3],["x2",318,16,0.2,5.7]],mods:{champLeft:2}},
  {id:26,name:"Rapid Gates",hp:456,turretEvery:1.6,skill:0.47,botFire:0.39,first:0,seed:3121,gates:[["x3",80,14,-0.24,0.9],["add5",200,16,0.22,3],["x2",320,13,-0.2,5.2]]},
  {id:27,name:"The Eater",hp:468,turretEvery:1.58,skill:0.48,botFire:0.39,first:0,seed:3191,gates:[["add10",82,14,-0.26,0.5],["x3",202,15,0.2,2.7],["sub3",322,13,-0.22,5.2]]},
  {id:28,name:"Swing Hard",hp:480,turretEvery:1.56,skill:0.49,botFire:0.38,first:0,seed:3271,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:29,name:"Tight Lane",hp:492,turretEvery:1.54,skill:0.5,botFire:0.38,first:0,seed:3347,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:30,name:"Gatekeeper",hp:510,turretEvery:1.52,skill:0.51,botFire:0.37,first:0,seed:3433,gates:[["x3",80,15,-0.22,0.4],["add10",200,14,0.26,2.9],["sub3",320,16,-0.2,5.3]],mods:{playerFire:0.27}},
  {id:31,name:"Midway I",hp:522,turretEvery:1.5,skill:0.52,botFire:0.37,first:0,seed:3511,gates:[["x2",80,13,0.3,0.2],["x3",200,15,-0.28,2.5],["add10",320,14,0.26,5]]},
  {id:32,name:"Midway II",hp:534,turretEvery:1.49,skill:0.53,botFire:0.36,first:0,seed:3583,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:33,name:"Midway III",hp:546,turretEvery:1.48,skill:0.54,botFire:0.36,first:0,seed:3659,gates:[["add10",82,14,-0.26,0.5],["x3",202,15,0.2,2.7],["sub3",322,13,-0.22,5.2]]},
  {id:34,name:"Midway IV",hp:558,turretEvery:1.47,skill:0.55,botFire:0.35,first:0,seed:3733,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:35,name:"Quick Start",hp:570,turretEvery:1.46,skill:0.56,botFire:0.35,first:0,seed:3803,gates:[["x3",80,14,-0.24,0.9],["add5",200,16,0.22,3],["x2",320,13,-0.2,5.2]],mods:{opening:2}},
  {id:36,name:"Long Push",hp:582,turretEvery:1.45,skill:0.57,botFire:0.34,first:0,seed:3881,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:37,name:"The Grinder",hp:594,turretEvery:1.44,skill:0.58,botFire:0.34,first:0,seed:3947,gates:[["x3",82,16,0.2,1.5],["sub3",202,14,-0.26,3.6],["add10",322,15,0.24,5.8]]},
  {id:38,name:"Crossfire",hp:606,turretEvery:1.43,skill:0.59,botFire:0.34,first:0,seed:4021,gates:[["add10",78,14,0.24,0.8],["x3",198,15,-0.22,3.1],["x2",318,14,0.2,5.5]]},
  {id:39,name:"Hard Swing",hp:618,turretEvery:1.42,skill:0.6,botFire:0.33,first:0,seed:4099,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:40,name:"Forty Walls",hp:636,turretEvery:1.41,skill:0.61,botFire:0.33,first:0,seed:4177,gates:[["x3",80,15,-0.22,0.4],["add10",200,14,0.26,2.9],["sub3",320,16,-0.2,5.3]],mods:{champLeft:4}},
  {id:41,name:"Halfway I",hp:648,turretEvery:1.4,skill:0.62,botFire:0.33,first:0,seed:4253,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:42,name:"Halfway II",hp:660,turretEvery:1.4,skill:0.63,botFire:0.32,first:0,seed:4327,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:43,name:"Halfway III",hp:672,turretEvery:1.39,skill:0.64,botFire:0.32,first:0,seed:4409,gates:[["add10",82,14,-0.26,0.5],["x3",202,15,0.2,2.7],["sub3",322,13,-0.22,5.2]]},
  {id:44,name:"Halfway IV",hp:684,turretEvery:1.39,skill:0.65,botFire:0.32,first:0,seed:4481,gates:[["x3",78,15,0.22,1],["add10",198,14,-0.24,3.3],["x2",318,16,0.2,5.7]]},
  {id:45,name:"Short Fuse",hp:696,turretEvery:1.38,skill:0.66,botFire:0.32,first:0,seed:4553,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]],mods:{sudden:120}},
  {id:46,name:"Halfway V",hp:708,turretEvery:1.38,skill:0.67,botFire:0.31,first:0,seed:4637,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:47,name:"Halfway VI",hp:720,turretEvery:1.37,skill:0.68,botFire:0.31,first:0,seed:4703,gates:[["x3",82,16,0.2,1.5],["sub3",202,14,-0.26,3.6],["add10",322,15,0.24,5.8]]},
  {id:48,name:"Halfway VII",hp:732,turretEvery:1.37,skill:0.69,botFire:0.31,first:0,seed:4789,gates:[["add10",78,14,0.24,0.8],["x3",198,15,-0.22,3.1],["x2",318,14,0.2,5.5]]},
  {id:49,name:"Halfway VIII",hp:744,turretEvery:1.36,skill:0.7,botFire:0.31,first:0,seed:4861,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:50,name:"Halfway Fortress",hp:762,turretEvery:1.36,skill:0.71,botFire:0.3,first:0,seed:4937,gates:[["x3",80,15,-0.22,0.4],["add10",200,14,0.26,2.9],["sub3",320,16,-0.2,5.3]],mods:{opening:4,champLeft:4}},
  {id:51,name:"Hard I",hp:774,turretEvery:1.35,skill:0.72,botFire:0.3,first:0,seed:5011,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:52,name:"Hard II",hp:786,turretEvery:1.35,skill:0.72,botFire:0.3,first:0,seed:5087,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:53,name:"Hard III",hp:798,turretEvery:1.35,skill:0.73,botFire:0.3,first:0,seed:5167,gates:[["add10",82,14,-0.26,0.5],["x3",202,15,0.2,2.7],["sub3",322,13,-0.22,5.2]]},
  {id:54,name:"Hard IV",hp:810,turretEvery:1.35,skill:0.73,botFire:0.3,first:0,seed:5237,gates:[["x3",78,15,0.22,1],["add10",198,14,-0.24,3.3],["x2",318,16,0.2,5.7]]},
  {id:55,name:"Slow Trigger",hp:822,turretEvery:1.35,skill:0.74,botFire:0.3,first:0,seed:5311,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]],mods:{playerFire:0.34}},
  {id:56,name:"Hard V",hp:834,turretEvery:1.35,skill:0.74,botFire:0.3,first:0,seed:5393,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:57,name:"Hard VI",hp:846,turretEvery:1.35,skill:0.75,botFire:0.3,first:0,seed:5467,gates:[["x3",82,16,0.2,1.5],["sub3",202,14,-0.26,3.6],["add10",322,15,0.24,5.8]]},
  {id:58,name:"Hard VII",hp:858,turretEvery:1.35,skill:0.75,botFire:0.3,first:0,seed:5531,gates:[["add10",78,14,0.24,0.8],["x3",198,15,-0.22,3.1],["x2",318,14,0.2,5.5]]},
  {id:59,name:"Hard VIII",hp:870,turretEvery:1.35,skill:0.76,botFire:0.3,first:0,seed:5617,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:60,name:"Sixty Gate",hp:888,turretEvery:1.35,skill:0.76,botFire:0.3,first:0,seed:5689,gates:[["x3",80,15,-0.22,0.4],["add10",200,14,0.26,2.9],["sub3",320,16,-0.2,5.3]],mods:{sudden:120}},
  {id:61,name:"Elite I",hp:900,turretEvery:1.35,skill:0.76,botFire:0.3,first:0,seed:5779,gates:[["x2",80,13,0.3,0.2],["x3",200,15,-0.28,2.5],["add10",320,14,0.26,5]]},
  {id:62,name:"Elite II",hp:910,turretEvery:1.35,skill:0.76,botFire:0.3,first:0,seed:5851,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:63,name:"Elite III",hp:920,turretEvery:1.35,skill:0.77,botFire:0.3,first:0,seed:5923,gates:[["add10",82,14,-0.26,0.5],["x3",202,15,0.2,2.7],["sub3",322,13,-0.22,5.2]]},
  {id:64,name:"Elite IV",hp:930,turretEvery:1.35,skill:0.77,botFire:0.3,first:0,seed:6007,gates:[["x3",78,15,0.22,1],["add10",198,14,-0.24,3.3],["x2",318,16,0.2,5.7]]},
  {id:65,name:"Thin Bench",hp:940,turretEvery:1.35,skill:0.77,botFire:0.3,first:0,seed:6089,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]],mods:{champLeft:2}},
  {id:66,name:"Elite V",hp:950,turretEvery:1.35,skill:0.78,botFire:0.3,first:0,seed:6163,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:67,name:"Elite VI",hp:960,turretEvery:1.35,skill:0.78,botFire:0.3,first:0,seed:6247,gates:[["x3",82,16,0.2,1.5],["sub3",202,14,-0.26,3.6],["add10",322,15,0.24,5.8]]},
  {id:68,name:"Elite VII",hp:970,turretEvery:1.35,skill:0.78,botFire:0.3,first:0,seed:6329,gates:[["add10",78,14,0.24,0.8],["x3",198,15,-0.22,3.1],["x2",318,14,0.2,5.5]]},
  {id:69,name:"Elite VIII",hp:980,turretEvery:1.35,skill:0.79,botFire:0.3,first:0,seed:6397,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:70,name:"Elite Gate",hp:995,turretEvery:1.35,skill:0.79,botFire:0.3,first:0,seed:6473,gates:[["x3",80,15,-0.22,0.4],["add10",200,14,0.26,2.9],["sub3",320,16,-0.2,5.3]],mods:{opening:2}},
  {id:71,name:"Master I",hp:1000,turretEvery:1.35,skill:0.79,botFire:0.3,first:0,seed:6551,gates:[["x2",80,13,0.3,0.2],["x3",200,15,-0.28,2.5],["add10",320,14,0.26,5]]},
  {id:72,name:"Master II",hp:1000,turretEvery:1.35,skill:0.79,botFire:0.3,first:0,seed:6637,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:73,name:"Master III",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:6709,gates:[["add10",82,14,-0.26,0.5],["x3",202,15,0.2,2.7],["sub3",322,13,-0.22,5.2]]},
  {id:74,name:"Master IV",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:6781,gates:[["x3",78,15,0.22,1],["add10",198,14,-0.24,3.3],["x2",318,16,0.2,5.7]]},
  {id:75,name:"Quick Trigger",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:6863,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]],mods:{playerFire:0.27}},
  {id:76,name:"Master V",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:6949,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:77,name:"Master VI",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7019,gates:[["x3",82,16,0.2,1.5],["sub3",202,14,-0.26,3.6],["add10",322,15,0.24,5.8]]},
  {id:78,name:"Master VII",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7093,gates:[["add10",78,14,0.24,0.8],["x3",198,15,-0.22,3.1],["x2",318,14,0.2,5.5]]},
  {id:79,name:"Master VIII",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7177,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:80,name:"Master Gate",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7247,gates:[["x3",80,15,-0.22,0.4],["add10",200,14,0.26,2.9],["sub3",320,16,-0.2,5.3]],mods:{champLeft:4}},
  {id:81,name:"Nightmare I",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7321,gates:[["x2",80,13,0.3,0.2],["x3",200,15,-0.28,2.5],["add10",320,14,0.26,5]]},
  {id:82,name:"Nightmare II",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7409,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:83,name:"Nightmare III",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7481,gates:[["add10",82,14,-0.26,0.5],["x3",202,15,0.2,2.7],["sub3",322,13,-0.22,5.2]]},
  {id:84,name:"Nightmare IV",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7559,gates:[["x3",78,15,0.22,1],["add10",198,14,-0.24,3.3],["x2",318,16,0.2,5.7]]},
  {id:85,name:"Short Fuse II",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7639,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]],mods:{sudden:120}},
  {id:86,name:"Nightmare V",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7717,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:87,name:"Nightmare VI",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7793,gates:[["x3",82,16,0.2,1.5],["sub3",202,14,-0.26,3.6],["add10",322,15,0.24,5.8]]},
  {id:88,name:"Nightmare VII",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7879,gates:[["add10",78,14,0.24,0.8],["x3",198,15,-0.22,3.1],["x2",318,14,0.2,5.5]]},
  {id:89,name:"Nightmare VIII",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:7951,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:90,name:"Nightmare Gate",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8023,gates:[["x3",80,15,-0.22,0.4],["add10",200,14,0.26,2.9],["sub3",320,16,-0.2,5.3]],mods:{opening:2}},
  {id:91,name:"Final Ascent I",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8101,gates:[["x2",80,13,0.3,0.2],["x3",200,15,-0.28,2.5],["add10",320,14,0.26,5]]},
  {id:92,name:"Final Ascent II",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8179,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:93,name:"Final Ascent III",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8263,gates:[["add10",82,14,-0.26,0.5],["x3",202,15,0.2,2.7],["sub3",322,13,-0.22,5.2]]},
  {id:94,name:"Final Ascent IV",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8339,gates:[["x3",78,15,0.22,1],["add10",198,14,-0.24,3.3],["x2",318,16,0.2,5.7]]},
  {id:95,name:"Thin Bench II",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8419,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]],mods:{champLeft:2}},
  {id:96,name:"Final Ascent V",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8497,gates:[["x2",78,15,0.26,0.3],["add10",198,15,-0.2,2.6],["x3",318,14,0.24,5]]},
  {id:97,name:"Final Ascent VI",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8573,gates:[["x3",82,16,0.2,1.5],["sub3",202,14,-0.26,3.6],["add10",322,15,0.24,5.8]]},
  {id:98,name:"Final Ascent VII",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8647,gates:[["add10",78,14,0.24,0.8],["x3",198,15,-0.22,3.1],["x2",318,14,0.2,5.5]]},
  {id:99,name:"The Brink",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8731,gates:[["x3",82,14,0.2,1.2],["add10",202,16,-0.24,3.4],["x2",322,13,0.22,5.6]]},
  {id:100,name:"Last Stand",hp:1000,turretEvery:1.35,skill:0.8,botFire:0.3,first:0,seed:8819,gates:[["x3",80,16,0.24,1.3],["add10",200,14,-0.2,3.5],["sub3",320,15,0.26,5.9]],mods:{opening:4,champLeft:4}},
];

function toLevel(entry: LegacyLevel): MobLevel {
  return {
    name: entry.name,
    hp: entry.hp,
    turretEvery: entry.turretEvery,
    skill: entry.skill,
    botFire: entry.botFire,
    first: entry.first,
    seed: entry.seed >>> 0,
    gates: entry.gates.map(([op, baseX, range, omega, phase]) => ({ op, baseX, range, omega, phase })),
    mods: entry.mods ? { ...entry.mods } : undefined,
    objective: { type: "target-score", target: entry.hp },
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/* --------------------------- endless generator 101+ --------------------------- */

const endlessCache = new Map<number, MobLevel>();

function rollEndlessCfg(tier: number, seed: number): SimConfig {
  const random = rng(seed);
  const strong: GateOp = random() < 0.5 ? "x3" : "x2";
  const add: GateOp = random() < 0.5 ? "add5" : "add10";
  const pool: readonly GateOp[] = ["x2", "x3", "add10", "sub3"];
  const third = pool[(random() * 4) | 0] ?? "x2";
  const ops = shuffle([strong, add, third], random);
  const gates = ops.map((op, i) => ({
    op,
    baseX: 78 + i * 122,
    range: 16 + random() * 8,
    omega: (0.24 + random() * 0.3) * (random() < 0.5 ? -1 : 1),
    phase: random() * 6.2832,
  }));
  return {
    hp: Math.min(1400, Math.round(520 + tier * 16 + random() * 40)),
    turretEvery: Math.max(1.35, 2.0 - tier * 0.012 - random() * 0.1),
    skill: Math.min(0.85, 0.68 + tier * 0.003 + random() * 0.03),
    botFire: Math.max(0.3, 0.46 - tier * 0.002),
    gates,
    seed,
    mods: { playerFire: FIRE_INT, champLeft: 3, opening: 3 },
  };
}

function fallbackCfg(li: number): SimConfig {
  const ops: readonly GateOp[] = ["x2", "add5", "x2"];
  return {
    hp: 180 + li * 40,
    turretEvery: 2.4,
    skill: 0.3 + 0.1 * li,
    botFire: 0.6,
    gates: ops.map((op, i) => ({
      op,
      baseX: 80 + i * 120,
      range: 14,
      omega: 0.25 * (i % 2 ? -1 : 1),
      phase: i * 2.1,
    })),
    seed: 0,
  };
}

/** Seeded, deterministic endless level; the legacy solvability proof is kept. */
export function generateEndlessLevel(levelNum: number): MobLevel {
  const n = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const cached = endlessCache.get(n);
  if (cached) return cached;
  const tier = n - CAMPAIGN_LEVELS;
  // No opening head start for the bot: under troop combat it decides the match.
  const first: 0 | 1 = 0;
  const seed = (n * 2654435761) >>> 0;
  let cfg: SimConfig | null = null;
  for (let k = 0; k < 6; k += 1) {
    const s = (seed + k * 7919) >>> 0;
    const candidate = rollEndlessCfg(tier, s);
    if (isSolvable(candidate, (s ^ 0x51ab) >>> 0, first)) {
      cfg = candidate;
      break;
    }
  }
  if (!cfg) {
    cfg = fallbackCfg(Math.min(9, 1 + Math.floor(tier / 15)));
    cfg.seed = seed;
    cfg.skill = Math.min(0.8, cfg.skill);
  }
  const level: MobLevel = {
    name: `Endless ${tier}`,
    endless: true,
    hp: cfg.hp,
    turretEvery: cfg.turretEvery,
    skill: cfg.skill,
    botFire: cfg.botFire,
    first,
    seed: cfg.seed,
    gates: cfg.gates.map((gate) => ({ ...gate })),
    mods: cfg.mods ? { ...cfg.mods } : undefined,
    objective: { type: "target-score", target: cfg.hp },
  };
  endlessCache.set(n, level);
  return level;
}

export const mobControlCampaign: LevelCampaign<MobLevel> = {
  gameId: "mob-control",
  levels: staticLevels("mob-control", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `mob-control-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): MobLevel {
  return getLevel(mobControlCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `Endless ${index - CAMPAIGN_LEVELS}` : `Level ${index}`;
}

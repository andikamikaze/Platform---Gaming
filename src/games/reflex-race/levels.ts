/*
 * Campaign data for reflex-race. Levels 1-100 are the legacy handcrafted
 * duel definitions from Gaming/reflex-race.js (LEVELS, verbatim); 101+ is
 * the legacy deterministic endless generator (seeded mulberry32, never
 * Math.random()).
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type ReflexLevelData, clamp, mulberry32, r3 } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/reflex-race.js. */
const LEVELS: readonly ReflexLevelData[] = [
  {"id":1,"name":"First Tap 1","bot":{"reactionMs":2600,"missRate":0.22,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":2,"name":"First Tap 2","bot":{"reactionMs":2550,"missRate":0.216,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":3,"name":"First Tap 3","bot":{"reactionMs":2500,"missRate":0.211,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":4,"name":"First Tap 4","bot":{"reactionMs":2450,"missRate":0.207,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":5,"name":"First Tap 5","bot":{"reactionMs":2400,"missRate":0.202,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":6,"name":"First Tap 6","bot":{"reactionMs":2350,"missRate":0.198,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":7,"name":"First Tap 7","bot":{"reactionMs":2300,"missRate":0.193,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":8,"name":"First Tap 8","bot":{"reactionMs":2250,"missRate":0.189,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":9,"name":"First Tap 9","bot":{"reactionMs":2200,"missRate":0.184,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":10,"name":"First Tap 10","bot":{"reactionMs":2150,"missRate":0.18,"jitter":0.2},"targetPoints":3,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":10},
  {"id":11,"name":"Quick Hands 1","bot":{"reactionMs":2050,"missRate":0.17,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":12,"name":"Quick Hands 2","bot":{"reactionMs":2014,"missRate":0.166,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":13,"name":"Quick Hands 3","bot":{"reactionMs":1979,"missRate":0.163,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":14,"name":"Quick Hands 4","bot":{"reactionMs":1943,"missRate":0.159,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":15,"name":"Quick Hands 5","bot":{"reactionMs":1907,"missRate":0.156,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":16,"name":"Quick Hands 6","bot":{"reactionMs":1871,"missRate":0.152,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":17,"name":"Quick Hands 7","bot":{"reactionMs":1836,"missRate":0.149,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":3,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":18,"name":"Quick Hands 8","bot":{"reactionMs":1800,"missRate":0.145,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":19,"name":"Quick Hands 9","bot":{"reactionMs":1764,"missRate":0.141,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":20,"name":"Quick Hands 10","bot":{"reactionMs":1729,"missRate":0.138,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":21,"name":"Quick Hands 11","bot":{"reactionMs":1693,"missRate":0.134,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":22,"name":"Quick Hands 12","bot":{"reactionMs":1657,"missRate":0.131,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":23,"name":"Quick Hands 13","bot":{"reactionMs":1621,"missRate":0.127,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":24,"name":"Quick Hands 14","bot":{"reactionMs":1586,"missRate":0.124,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":25,"name":"Quick Hands 15","bot":{"reactionMs":1550,"missRate":0.12,"jitter":0.2},"targetPoints":4,"boardSize":6,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":9},
  {"id":26,"name":"Sharp Eyes 1","bot":{"reactionMs":1500,"missRate":0.11,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":27,"name":"Sharp Eyes 2","bot":{"reactionMs":1479,"missRate":0.108,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":28,"name":"Sharp Eyes 3","bot":{"reactionMs":1458,"missRate":0.107,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":29,"name":"Sharp Eyes 4","bot":{"reactionMs":1437,"missRate":0.105,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":30,"name":"Sharp Eyes 5","bot":{"reactionMs":1416,"missRate":0.104,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":31,"name":"Sharp Eyes 6","bot":{"reactionMs":1395,"missRate":0.102,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":32,"name":"Sharp Eyes 7","bot":{"reactionMs":1374,"missRate":0.101,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":33,"name":"Sharp Eyes 8","bot":{"reactionMs":1353,"missRate":0.099,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":34,"name":"Sharp Eyes 9","bot":{"reactionMs":1332,"missRate":0.097,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":35,"name":"Sharp Eyes 10","bot":{"reactionMs":1311,"missRate":0.096,"jitter":0.2},"targetPoints":4,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":36,"name":"Sharp Eyes 11","bot":{"reactionMs":1289,"missRate":0.094,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":37,"name":"Sharp Eyes 12","bot":{"reactionMs":1268,"missRate":0.093,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":38,"name":"Sharp Eyes 13","bot":{"reactionMs":1247,"missRate":0.091,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":39,"name":"Sharp Eyes 14","bot":{"reactionMs":1226,"missRate":0.089,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":40,"name":"Sharp Eyes 15","bot":{"reactionMs":1205,"missRate":0.088,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":41,"name":"Sharp Eyes 16","bot":{"reactionMs":1184,"missRate":0.086,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":42,"name":"Sharp Eyes 17","bot":{"reactionMs":1163,"missRate":0.085,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":43,"name":"Sharp Eyes 18","bot":{"reactionMs":1142,"missRate":0.083,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":44,"name":"Sharp Eyes 19","bot":{"reactionMs":1121,"missRate":0.082,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":45,"name":"Sharp Eyes 20","bot":{"reactionMs":1100,"missRate":0.08,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":46,"name":"Fast Lane 1","bot":{"reactionMs":1050,"missRate":0.07,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":47,"name":"Fast Lane 2","bot":{"reactionMs":1039,"missRate":0.069,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":48,"name":"Fast Lane 3","bot":{"reactionMs":1029,"missRate":0.068,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":49,"name":"Fast Lane 4","bot":{"reactionMs":1018,"missRate":0.068,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":50,"name":"Fast Lane 5","bot":{"reactionMs":1008,"missRate":0.067,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":51,"name":"Fast Lane 6","bot":{"reactionMs":997,"missRate":0.066,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":52,"name":"Fast Lane 7","bot":{"reactionMs":987,"missRate":0.065,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":53,"name":"Fast Lane 8","bot":{"reactionMs":976,"missRate":0.064,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":54,"name":"Fast Lane 9","bot":{"reactionMs":966,"missRate":0.064,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":55,"name":"Fast Lane 10","bot":{"reactionMs":955,"missRate":0.063,"jitter":0.2},"targetPoints":5,"boardSize":7,"attrSet":{"shapes":4,"colors":4},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":56,"name":"Fast Lane 11","bot":{"reactionMs":945,"missRate":0.062,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":57,"name":"Fast Lane 12","bot":{"reactionMs":934,"missRate":0.061,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":58,"name":"Fast Lane 13","bot":{"reactionMs":924,"missRate":0.061,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":59,"name":"Fast Lane 14","bot":{"reactionMs":913,"missRate":0.06,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":60,"name":"Fast Lane 15","bot":{"reactionMs":903,"missRate":0.059,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":61,"name":"Fast Lane 16","bot":{"reactionMs":892,"missRate":0.058,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":62,"name":"Fast Lane 17","bot":{"reactionMs":882,"missRate":0.057,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":63,"name":"Fast Lane 18","bot":{"reactionMs":871,"missRate":0.057,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":64,"name":"Fast Lane 19","bot":{"reactionMs":861,"missRate":0.056,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":65,"name":"Fast Lane 20","bot":{"reactionMs":850,"missRate":0.055,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":8},
  {"id":66,"name":"Overdrive 1","bot":{"reactionMs":820,"missRate":0.05,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":67,"name":"Overdrive 2","bot":{"reactionMs":813,"missRate":0.049,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":68,"name":"Overdrive 3","bot":{"reactionMs":806,"missRate":0.049,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":69,"name":"Overdrive 4","bot":{"reactionMs":799,"missRate":0.048,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":70,"name":"Overdrive 5","bot":{"reactionMs":793,"missRate":0.048,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":71,"name":"Overdrive 6","bot":{"reactionMs":786,"missRate":0.047,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":72,"name":"Overdrive 7","bot":{"reactionMs":779,"missRate":0.047,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":73,"name":"Overdrive 8","bot":{"reactionMs":772,"missRate":0.046,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":74,"name":"Overdrive 9","bot":{"reactionMs":765,"missRate":0.046,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":75,"name":"Overdrive 10","bot":{"reactionMs":758,"missRate":0.045,"jitter":0.2},"targetPoints":5,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":76,"name":"Overdrive 11","bot":{"reactionMs":752,"missRate":0.045,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":77,"name":"Overdrive 12","bot":{"reactionMs":745,"missRate":0.044,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":78,"name":"Overdrive 13","bot":{"reactionMs":738,"missRate":0.044,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":79,"name":"Overdrive 14","bot":{"reactionMs":731,"missRate":0.043,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":80,"name":"Overdrive 15","bot":{"reactionMs":724,"missRate":0.043,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":81,"name":"Overdrive 16","bot":{"reactionMs":717,"missRate":0.042,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":82,"name":"Overdrive 17","bot":{"reactionMs":711,"missRate":0.042,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":83,"name":"Overdrive 18","bot":{"reactionMs":704,"missRate":0.041,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":84,"name":"Overdrive 19","bot":{"reactionMs":697,"missRate":0.041,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":85,"name":"Overdrive 20","bot":{"reactionMs":690,"missRate":0.04,"jitter":0.2},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":86,"name":"Reflex Master 1","bot":{"reactionMs":680,"missRate":0.04,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":87,"name":"Reflex Master 2","bot":{"reactionMs":667,"missRate":0.04,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":88,"name":"Reflex Master 3","bot":{"reactionMs":654,"missRate":0.039,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":89,"name":"Reflex Master 4","bot":{"reactionMs":641,"missRate":0.039,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":90,"name":"Reflex Master 5","bot":{"reactionMs":629,"missRate":0.039,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":91,"name":"Reflex Master 6","bot":{"reactionMs":616,"missRate":0.038,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":92,"name":"Reflex Master 7","bot":{"reactionMs":603,"missRate":0.038,"jitter":0.18},"targetPoints":6,"boardSize":8,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":93,"name":"Reflex Master 8","bot":{"reactionMs":590,"missRate":0.038,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":94,"name":"Reflex Master 9","bot":{"reactionMs":577,"missRate":0.037,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":95,"name":"Reflex Master 10","bot":{"reactionMs":564,"missRate":0.037,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":96,"name":"Reflex Master 11","bot":{"reactionMs":551,"missRate":0.036,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":97,"name":"Reflex Master 12","bot":{"reactionMs":539,"missRate":0.036,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":98,"name":"Reflex Master 13","bot":{"reactionMs":526,"missRate":0.036,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":99,"name":"Reflex Master 14","bot":{"reactionMs":513,"missRate":0.035,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
  {"id":100,"name":"Reflex Master 15","bot":{"reactionMs":500,"missRate":0.035,"jitter":0.18},"targetPoints":7,"boardSize":9,"attrSet":{"shapes":5,"colors":5},"mods":{"lockoutMs":1500,"penalty":1,"matchBias":0.5},"timeLimitSec":7},
];

export const LEGACY_LEVELS = LEVELS;

/**
 * Endless 101+ - deterministic from the level number, clamped to fairness
 * caps: the bot is never faster than 495ms, never fewer than 6s per round,
 * target <= 8.
 */
export function generateEndlessLevel(n: number): ReflexLevelData {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.trunc(n) || CAMPAIGN_LEVELS + 1);
  const k = num - CAMPAIGN_LEVELS;
  const rng = mulberry32((num * 2654435761) >>> 0);
  const tier = Math.min(k, 500);
  const reactionMs = clamp(Math.round(505 - tier * 0.02), 495, 505);
  const missRate = clamp(r3(0.045 - tier * 0.00003), 0.03, 0.045);
  const targetPoints = clamp(6 + Math.floor(tier / 30), 6, 8);
  const boardSize = clamp(8 + Math.floor(tier / 50), 8, 9);
  const timeLimitSec = Math.max(6, 7 - Math.floor(tier / 150));
  return {
    id: num,
    name: `Endless ${k}`,
    endless: true,
    bot: {
      reactionMs: clamp(reactionMs + Math.round(rng() * 8), 495, 520),
      missRate: clamp(r3(missRate + rng() * 0.003), 0.03, 0.05),
      jitter: r3(0.18 + rng() * 0.02),
    },
    targetPoints,
    boardSize,
    attrSet: { shapes: 5, colors: 5 },
    mods: { lockoutMs: 1500, penalty: 1, matchBias: 0.5 },
    timeLimitSec,
  };
}

/** Static level 1-100 or the deterministic endless level for 101+. */
export function levelFor(n: number): ReflexLevelData {
  const num = Math.max(1, Math.floor(Number(n) || 1));
  if (num <= CAMPAIGN_LEVELS) {
    const level = LEVELS[num - 1];
    if (level) return level;
  }
  return generateEndlessLevel(num);
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const reflexRaceCampaign: LevelCampaign<ReflexLevelData> = defineCampaign({
  gameId: "reflex-race",
  levels: staticLevels("reflex-race", LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `reflex-race-${String(index).padStart(3, "0")}`,
      index,
      difficulty: difficultyFor(index),
      data: generateEndlessLevel(index),
    };
  },
});

export function levelConfig(index: number): ReflexLevelData {
  return getLevel(reflexRaceCampaign, Math.max(1, Math.floor(Number(index) || 1))).data;
}

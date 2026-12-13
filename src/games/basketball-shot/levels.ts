/*
 * Campaign data for basketball-shot. Levels 1-100 are the handcrafted legacy
 * campaign ported from Gaming/basketball-shot.js; 101+ is the legacy endless
 * generator (seeded mulberry32, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import {
  BANDS,
  clamp,
  findSolution,
  mulberry32,
  type BasketballAi,
  type BasketballArena,
  type BasketballHandicap,
  type BasketballLevel,
  type BasketballSpot,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel {
  id: number;
  name: string;
  rounds: number;
  ai: BasketballAi;
  handicap: BasketballHandicap;
  arena: BasketballArena;
  target: { kind: string };
  spots: Array<{ x: number }>;
}

/* Ported verbatim from Gaming/basketball-shot.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  {"id":1,"name":"Layup Drill","rounds":3,"ai":{"make":0.165,"thinkMin":1200,"thinkMax":1700,"jitterA":11.7,"jitterP":0.156},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":945},"target":{"kind":"win"},"spots":[{"x":1140},{"x":1015},{"x":1170}]},
  {"id":2,"name":"Free Throw","rounds":3,"ai":{"make":0.18,"thinkMin":1200,"thinkMax":1700,"jitterA":11.4,"jitterP":0.152},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":940},"target":{"kind":"win"},"spots":[{"x":1155},{"x":1030},{"x":1185}]},
  {"id":3,"name":"Corner Shot","rounds":3,"ai":{"make":0.195,"thinkMin":1200,"thinkMax":1700,"jitterA":11.1,"jitterP":0.148},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":935},"target":{"kind":"win"},"spots":[{"x":1170},{"x":1045},{"x":1200}]},
  {"id":4,"name":"Mid Range","rounds":3,"ai":{"make":0.21,"thinkMin":1200,"thinkMax":1700,"jitterA":10.8,"jitterP":0.144},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":930},"target":{"kind":"win"},"spots":[{"x":1185},{"x":1060},{"x":1125}]},
  {"id":5,"name":"Arc Test","rounds":3,"ai":{"make":0.225,"thinkMin":1200,"thinkMax":1700,"jitterA":10.5,"jitterP":0.14},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":950},"target":{"kind":"win"},"spots":[{"x":1200},{"x":1070},{"x":1140}]},
  {"id":6,"name":"Warmup","rounds":3,"ai":{"make":0.24,"thinkMin":1200,"thinkMax":1700,"jitterA":10.2,"jitterP":0.136},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":945},"target":{"kind":"win"},"spots":[{"x":1125},{"x":985},{"x":1155}]},
  {"id":7,"name":"Bank Shot","rounds":3,"ai":{"make":0.255,"thinkMin":1200,"thinkMax":1700,"jitterA":9.9,"jitterP":0.132},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":940},"target":{"kind":"win"},"spots":[{"x":1140},{"x":1000},{"x":1170}]},
  {"id":8,"name":"Rhythm","rounds":3,"ai":{"make":0.27,"thinkMin":1200,"thinkMax":1700,"jitterA":9.6,"jitterP":0.128},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":935},"target":{"kind":"win"},"spots":[{"x":1155},{"x":1015},{"x":1185}]},
  {"id":9,"name":"Step Back","rounds":3,"ai":{"make":0.285,"thinkMin":1200,"thinkMax":1700,"jitterA":9.3,"jitterP":0.124},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":930},"target":{"kind":"win"},"spots":[{"x":1170},{"x":1030},{"x":1200}]},
  {"id":10,"name":"Baseline","rounds":3,"ai":{"make":0.3,"thinkMin":1200,"thinkMax":1700,"jitterA":9,"jitterP":0.12},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":950},"target":{"kind":"win"},"spots":[{"x":1185},{"x":1045},{"x":1125}]},
  {"id":11,"name":"Pickup Game","rounds":3,"ai":{"make":0.288,"thinkMin":1100,"thinkMax":1600,"jitterA":8.85,"jitterP":0.128},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":945},"target":{"kind":"win"},"spots":[{"x":1200},{"x":1060},{"x":1140}]},
  {"id":12,"name":"Fast Break","rounds":3,"ai":{"make":0.296,"thinkMin":1100,"thinkMax":1600,"jitterA":8.7,"jitterP":0.126},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":940},"target":{"kind":"win"},"spots":[{"x":1125},{"x":1070},{"x":1155}]},
  {"id":13,"name":"Paint Attack","rounds":3,"ai":{"make":0.304,"thinkMin":1100,"thinkMax":1600,"jitterA":8.55,"jitterP":0.124},"handicap":{"player":0,"bot":0},"arena":{"label":"Street Court","threeX":935},"target":{"kind":"win"},"spots":[{"x":1140},{"x":985},{"x":1170}]},
  {"id":14,"name":"Wing Shot","rounds":3,"ai":{"make":0.312,"thinkMin":1100,"thinkMax":1600,"jitterA":8.4,"jitterP":0.122},"handicap":{"player":0,"bot":1},"arena":{"label":"School Gym","threeX":930},"target":{"kind":"win"},"spots":[{"x":1155},{"x":1000},{"x":1185}]},
  {"id":15,"name":"Top Key","rounds":3,"ai":{"make":0.32,"thinkMin":1100,"thinkMax":1600,"jitterA":8.25,"jitterP":0.12},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":950},"target":{"kind":"win"},"spots":[{"x":1170},{"x":1015},{"x":1200}]},
  {"id":16,"name":"Elbow Jumper","rounds":3,"ai":{"make":0.328,"thinkMin":1100,"thinkMax":1600,"jitterA":8.1,"jitterP":0.118},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":945},"target":{"kind":"win"},"spots":[{"x":1185},{"x":1030},{"x":1125}]},
  {"id":17,"name":"Pocket Three","rounds":3,"ai":{"make":0.336,"thinkMin":1100,"thinkMax":1600,"jitterA":7.95,"jitterP":0.116},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":940},"target":{"kind":"win"},"spots":[{"x":1200},{"x":1045},{"x":1140}]},
  {"id":18,"name":"Drive By","rounds":3,"ai":{"make":0.344,"thinkMin":1100,"thinkMax":1600,"jitterA":7.8,"jitterP":0.114},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":935},"target":{"kind":"win"},"spots":[{"x":1125},{"x":1060},{"x":1155}]},
  {"id":19,"name":"Pull Up","rounds":4,"ai":{"make":0.352,"thinkMin":1100,"thinkMax":1600,"jitterA":7.65,"jitterP":0.112},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":930},"target":{"kind":"win"},"spots":[{"x":1140},{"x":1070},{"x":1170},{"x":1000}]},
  {"id":20,"name":"Fade Away","rounds":4,"ai":{"make":0.36,"thinkMin":1100,"thinkMax":1600,"jitterA":7.5,"jitterP":0.11},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":950},"target":{"kind":"win"},"spots":[{"x":1155},{"x":985},{"x":1185},{"x":1015}]},
  {"id":21,"name":"Spot Up","rounds":4,"ai":{"make":0.368,"thinkMin":1100,"thinkMax":1600,"jitterA":7.35,"jitterP":0.108},"handicap":{"player":0,"bot":1},"arena":{"label":"School Gym","threeX":945},"target":{"kind":"win"},"spots":[{"x":1170},{"x":1000},{"x":1200},{"x":1030}]},
  {"id":22,"name":"Catch Shoot","rounds":4,"ai":{"make":0.376,"thinkMin":1100,"thinkMax":1600,"jitterA":7.2,"jitterP":0.106},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":940},"target":{"kind":"win"},"spots":[{"x":1185},{"x":1015},{"x":1125},{"x":1045}]},
  {"id":23,"name":"Transition","rounds":4,"ai":{"make":0.384,"thinkMin":1100,"thinkMax":1600,"jitterA":7.05,"jitterP":0.104},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":935},"target":{"kind":"win"},"spots":[{"x":1200},{"x":1030},{"x":1140},{"x":1060}]},
  {"id":24,"name":"Second Chance","rounds":4,"ai":{"make":0.392,"thinkMin":1100,"thinkMax":1600,"jitterA":6.9,"jitterP":0.102},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":930},"target":{"kind":"win"},"spots":[{"x":1125},{"x":1045},{"x":1155},{"x":1070}]},
  {"id":25,"name":"Clutch Time","rounds":4,"ai":{"make":0.4,"thinkMin":1100,"thinkMax":1600,"jitterA":6.75,"jitterP":0.1},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":950},"target":{"kind":"win"},"spots":[{"x":1140},{"x":1060},{"x":1170},{"x":985}]},
  {"id":26,"name":"Pressure Cooker","rounds":4,"ai":{"make":0.406,"thinkMin":1000,"thinkMax":1500,"jitterA":6.9,"jitterP":0.099},"handicap":{"player":0,"bot":0},"arena":{"label":"School Gym","threeX":945},"target":{"kind":"win"},"spots":[{"x":1070},{"x":1185},{"x":840},{"x":1015}]},
  {"id":27,"name":"Cross Court","rounds":4,"ai":{"make":0.412,"thinkMin":1000,"thinkMax":1500,"jitterA":6.8,"jitterP":0.097},"handicap":{"player":1,"bot":0},"arena":{"label":"Rooftop","threeX":940},"target":{"kind":"win"},"spots":[{"x":985},{"x":1200},{"x":855},{"x":1030}]},
  {"id":28,"name":"Deep Range","rounds":4,"ai":{"make":0.418,"thinkMin":1000,"thinkMax":1500,"jitterA":6.7,"jitterP":0.096},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":935},"target":{"kind":"win"},"spots":[{"x":1000},{"x":1125},{"x":870},{"x":1045}]},
  {"id":29,"name":"No Man Land","rounds":4,"ai":{"make":0.424,"thinkMin":1000,"thinkMax":1500,"jitterA":6.6,"jitterP":0.094},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":930},"target":{"kind":"win"},"spots":[{"x":1015},{"x":1140},{"x":885},{"x":1060}]},
  {"id":30,"name":"Triple Threat","rounds":4,"ai":{"make":0.43,"thinkMin":1000,"thinkMax":1500,"jitterA":6.5,"jitterP":0.093},"handicap":{"player":0,"bot":1},"arena":{"label":"Rooftop","threeX":950},"target":{"kind":"win"},"spots":[{"x":1030},{"x":1155},{"x":900},{"x":1070}]},
  {"id":31,"name":"Box Out","rounds":4,"ai":{"make":0.436,"thinkMin":1000,"thinkMax":1500,"jitterA":6.4,"jitterP":0.091},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":945},"target":{"kind":"win"},"spots":[{"x":1045},{"x":1170},{"x":915},{"x":985}]},
  {"id":32,"name":"Glass Work","rounds":4,"ai":{"make":0.442,"thinkMin":1000,"thinkMax":1500,"jitterA":6.3,"jitterP":0.09},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":940},"target":{"kind":"win"},"spots":[{"x":1060},{"x":1185},{"x":825},{"x":1000}]},
  {"id":33,"name":"Swish Run","rounds":4,"ai":{"make":0.448,"thinkMin":1000,"thinkMax":1500,"jitterA":6.2,"jitterP":0.088},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":935},"target":{"kind":"win"},"spots":[{"x":1070},{"x":1200},{"x":840},{"x":1015}]},
  {"id":34,"name":"Net Burner","rounds":4,"ai":{"make":0.454,"thinkMin":1000,"thinkMax":1500,"jitterA":6.1,"jitterP":0.087},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":930},"target":{"kind":"win"},"spots":[{"x":985},{"x":1125},{"x":855},{"x":1030}]},
  {"id":35,"name":"Rim Rattle","rounds":4,"ai":{"make":0.46,"thinkMin":1000,"thinkMax":1500,"jitterA":6,"jitterP":0.085},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":950},"target":{"kind":"win"},"spots":[{"x":1000},{"x":1140},{"x":870},{"x":1045}]},
  {"id":36,"name":"Backboard","rounds":4,"ai":{"make":0.466,"thinkMin":1000,"thinkMax":1500,"jitterA":5.9,"jitterP":0.084},"handicap":{"player":1,"bot":1},"arena":{"label":"Rooftop","threeX":945},"target":{"kind":"win"},"spots":[{"x":1015},{"x":1155},{"x":885},{"x":1060}]},
  {"id":37,"name":"Arc Master","rounds":4,"ai":{"make":0.472,"thinkMin":1000,"thinkMax":1500,"jitterA":5.8,"jitterP":0.082},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":940},"target":{"kind":"win"},"spots":[{"x":1030},{"x":1170},{"x":900},{"x":1070}]},
  {"id":38,"name":"Long Bomb","rounds":4,"ai":{"make":0.478,"thinkMin":1000,"thinkMax":1500,"jitterA":5.7,"jitterP":0.081},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":935},"target":{"kind":"win"},"spots":[{"x":1045},{"x":1185},{"x":915},{"x":985}]},
  {"id":39,"name":"Sniper","rounds":4,"ai":{"make":0.484,"thinkMin":1000,"thinkMax":1500,"jitterA":5.6,"jitterP":0.079},"handicap":{"player":0,"bot":0},"arena":{"label":"Rooftop","threeX":930},"target":{"kind":"win"},"spots":[{"x":1060},{"x":1200},{"x":825},{"x":1000}]},
  {"id":40,"name":"Deadeye","rounds":4,"ai":{"make":0.49,"thinkMin":1000,"thinkMax":1500,"jitterA":5.5,"jitterP":0.078},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":950},"target":{"kind":"win"},"spots":[{"x":1070},{"x":1125},{"x":840},{"x":1015}]},
  {"id":41,"name":"Hot Hand","rounds":4,"ai":{"make":0.496,"thinkMin":1000,"thinkMax":1500,"jitterA":5.4,"jitterP":0.076},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":945},"target":{"kind":"win"},"spots":[{"x":985},{"x":1140},{"x":855},{"x":1030}]},
  {"id":42,"name":"On Fire","rounds":4,"ai":{"make":0.502,"thinkMin":1000,"thinkMax":1500,"jitterA":5.3,"jitterP":0.075},"handicap":{"player":0,"bot":1},"arena":{"label":"Beachside","threeX":940},"target":{"kind":"win"},"spots":[{"x":1000},{"x":1155},{"x":870},{"x":1045}]},
  {"id":43,"name":"Ice Veins","rounds":4,"ai":{"make":0.508,"thinkMin":1000,"thinkMax":1500,"jitterA":5.2,"jitterP":0.073},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":935},"target":{"kind":"win"},"spots":[{"x":1015},{"x":1170},{"x":885},{"x":1060}]},
  {"id":44,"name":"Buzzer Beater","rounds":4,"ai":{"make":0.514,"thinkMin":1000,"thinkMax":1500,"jitterA":5.1,"jitterP":0.072},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":930},"target":{"kind":"win"},"spots":[{"x":1030},{"x":1185},{"x":900},{"x":1070}]},
  {"id":45,"name":"Full Court","rounds":4,"ai":{"make":0.52,"thinkMin":1000,"thinkMax":1500,"jitterA":5,"jitterP":0.07},"handicap":{"player":1,"bot":0},"arena":{"label":"Beachside","threeX":950},"target":{"kind":"win"},"spots":[{"x":1045},{"x":1200},{"x":915},{"x":985}]},
  {"id":46,"name":"Half Court","rounds":4,"ai":{"make":0.505,"thinkMin":900,"thinkMax":1400,"jitterA":4.92,"jitterP":0.079},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":945},"target":{"kind":"win"},"spots":[{"x":1070},{"x":825},{"x":1155},{"x":855}]},
  {"id":47,"name":"Paint Battle","rounds":4,"ai":{"make":0.51,"thinkMin":900,"thinkMax":1400,"jitterA":4.84,"jitterP":0.078},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":940},"target":{"kind":"win"},"spots":[{"x":985},{"x":840},{"x":1170},{"x":870}]},
  {"id":48,"name":"Perimeter","rounds":4,"ai":{"make":0.515,"thinkMin":900,"thinkMax":1400,"jitterA":4.76,"jitterP":0.077},"handicap":{"player":1,"bot":1},"arena":{"label":"Beachside","threeX":935},"target":{"kind":"win"},"spots":[{"x":1000},{"x":855},{"x":1185},{"x":885}]},
  {"id":49,"name":"Downtown","rounds":4,"ai":{"make":0.52,"thinkMin":900,"thinkMax":1400,"jitterA":4.68,"jitterP":0.076},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":930},"target":{"kind":"win"},"spots":[{"x":1015},{"x":870},{"x":1200},{"x":900}]},
  {"id":50,"name":"Money Ball","rounds":4,"ai":{"make":0.525,"thinkMin":900,"thinkMax":1400,"jitterA":4.6,"jitterP":0.075},"handicap":{"player":0,"bot":2},"arena":{"label":"Beachside","threeX":950},"target":{"kind":"win"},"spots":[{"x":1030},{"x":885},{"x":1125},{"x":915}]},
  {"id":51,"name":"And One","rounds":4,"ai":{"make":0.53,"thinkMin":900,"thinkMax":1400,"jitterA":4.52,"jitterP":0.074},"handicap":{"player":0,"bot":1},"arena":{"label":"Beachside","threeX":945},"target":{"kind":"win"},"spots":[{"x":1045},{"x":900},{"x":1140},{"x":825}]},
  {"id":52,"name":"Double Team","rounds":4,"ai":{"make":0.535,"thinkMin":900,"thinkMax":1400,"jitterA":4.44,"jitterP":0.073},"handicap":{"player":0,"bot":0},"arena":{"label":"Beachside","threeX":940},"target":{"kind":"win"},"spots":[{"x":1060},{"x":915},{"x":1155},{"x":840}]},
  {"id":53,"name":"Zone Break","rounds":4,"ai":{"make":0.54,"thinkMin":900,"thinkMax":1400,"jitterA":4.36,"jitterP":0.072},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":935},"target":{"kind":"win"},"spots":[{"x":1070},{"x":825},{"x":1170},{"x":855}]},
  {"id":54,"name":"Press Break","rounds":4,"ai":{"make":0.545,"thinkMin":900,"thinkMax":1400,"jitterA":4.28,"jitterP":0.071},"handicap":{"player":0,"bot":1},"arena":{"label":"Downtown","threeX":930},"target":{"kind":"win"},"spots":[{"x":985},{"x":840},{"x":1185},{"x":870}]},
  {"id":55,"name":"Fast Hands","rounds":4,"ai":{"make":0.55,"thinkMin":900,"thinkMax":1400,"jitterA":4.2,"jitterP":0.07},"handicap":{"player":0,"bot":2},"arena":{"label":"Downtown","threeX":950},"target":{"kind":"win"},"spots":[{"x":1000},{"x":855},{"x":1200},{"x":885}]},
  {"id":56,"name":"Quick Release","rounds":5,"ai":{"make":0.555,"thinkMin":900,"thinkMax":1400,"jitterA":4.12,"jitterP":0.069},"handicap":{"player":1,"bot":0},"arena":{"label":"Downtown","threeX":945},"target":{"kind":"win"},"spots":[{"x":1015},{"x":870},{"x":1125},{"x":900},{"x":1070}]},
  {"id":57,"name":"High Arc","rounds":5,"ai":{"make":0.56,"thinkMin":900,"thinkMax":1400,"jitterA":4.04,"jitterP":0.068},"handicap":{"player":0,"bot":1},"arena":{"label":"Downtown","threeX":940},"target":{"kind":"win"},"spots":[{"x":1030},{"x":885},{"x":1140},{"x":915},{"x":985}]},
  {"id":58,"name":"Soft Touch","rounds":5,"ai":{"make":0.565,"thinkMin":900,"thinkMax":1400,"jitterA":3.96,"jitterP":0.067},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":935},"target":{"kind":"win"},"spots":[{"x":1045},{"x":900},{"x":1155},{"x":825},{"x":1000}]},
  {"id":59,"name":"Iron Will","rounds":5,"ai":{"make":0.57,"thinkMin":900,"thinkMax":1400,"jitterA":3.88,"jitterP":0.066},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":930},"target":{"kind":"win"},"spots":[{"x":1060},{"x":915},{"x":1170},{"x":840},{"x":1015}]},
  {"id":60,"name":"Steady Aim","rounds":5,"ai":{"make":0.575,"thinkMin":900,"thinkMax":1400,"jitterA":3.8,"jitterP":0.065},"handicap":{"player":0,"bot":2},"arena":{"label":"Downtown","threeX":950},"target":{"kind":"win"},"spots":[{"x":1070},{"x":825},{"x":1185},{"x":855},{"x":1030}]},
  {"id":61,"name":"Sharp Shooter","rounds":5,"ai":{"make":0.58,"thinkMin":900,"thinkMax":1400,"jitterA":3.72,"jitterP":0.064},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":945},"target":{"kind":"win"},"spots":[{"x":985},{"x":840},{"x":1200},{"x":870},{"x":1045}]},
  {"id":62,"name":"Pure Stroke","rounds":5,"ai":{"make":0.585,"thinkMin":900,"thinkMax":1400,"jitterA":3.64,"jitterP":0.063},"handicap":{"player":0,"bot":0},"arena":{"label":"Downtown","threeX":940},"target":{"kind":"win"},"spots":[{"x":1000},{"x":855},{"x":1125},{"x":885},{"x":1060}]},
  {"id":63,"name":"Clean Release","rounds":5,"ai":{"make":0.59,"thinkMin":900,"thinkMax":1400,"jitterA":3.56,"jitterP":0.062},"handicap":{"player":0,"bot":1},"arena":{"label":"Downtown","threeX":935},"target":{"kind":"win"},"spots":[{"x":1015},{"x":870},{"x":1140},{"x":900},{"x":1070}]},
  {"id":64,"name":"Sweet Spot","rounds":5,"ai":{"make":0.595,"thinkMin":900,"thinkMax":1400,"jitterA":3.48,"jitterP":0.061},"handicap":{"player":1,"bot":0},"arena":{"label":"Downtown","threeX":930},"target":{"kind":"win"},"spots":[{"x":1030},{"x":885},{"x":1155},{"x":915},{"x":985}]},
  {"id":65,"name":"Nothing But Net","rounds":5,"ai":{"make":0.6,"thinkMin":900,"thinkMax":1400,"jitterA":3.4,"jitterP":0.06},"handicap":{"player":0,"bot":2},"arena":{"label":"Downtown","threeX":950},"target":{"kind":"win"},"spots":[{"x":1045},{"x":900},{"x":1170},{"x":825},{"x":1000}]},
  {"id":66,"name":"Hoop Dreams","rounds":5,"ai":{"make":0.585,"thinkMin":800,"thinkMax":1250,"jitterA":3.45,"jitterP":0.059},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":945},"target":{"kind":"win"},"spots":[{"x":870},{"x":1045},{"x":900},{"x":1170},{"x":825}]},
  {"id":67,"name":"Court Vision","rounds":5,"ai":{"make":0.59,"thinkMin":800,"thinkMax":1250,"jitterA":3.4,"jitterP":0.058},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":940},"target":{"kind":"win"},"spots":[{"x":885},{"x":1060},{"x":915},{"x":1185},{"x":840}]},
  {"id":68,"name":"Floor General","rounds":5,"ai":{"make":0.595,"thinkMin":800,"thinkMax":1250,"jitterA":3.35,"jitterP":0.058},"handicap":{"player":1,"bot":2},"arena":{"label":"Neon Arena","threeX":935},"target":{"kind":"win"},"spots":[{"x":900},{"x":1070},{"x":825},{"x":1200},{"x":855}]},
  {"id":69,"name":"Point Guard","rounds":5,"ai":{"make":0.6,"thinkMin":800,"thinkMax":1250,"jitterA":3.3,"jitterP":0.057},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":930},"target":{"kind":"win"},"spots":[{"x":915},{"x":985},{"x":840},{"x":1125},{"x":870}]},
  {"id":70,"name":"Shooting Guard","rounds":5,"ai":{"make":0.605,"thinkMin":800,"thinkMax":1250,"jitterA":3.25,"jitterP":0.056},"handicap":{"player":2,"bot":1},"arena":{"label":"Neon Arena","threeX":950},"target":{"kind":"win"},"spots":[{"x":825},{"x":1000},{"x":855},{"x":1140},{"x":885}]},
  {"id":71,"name":"Small Forward","rounds":5,"ai":{"make":0.61,"thinkMin":800,"thinkMax":1250,"jitterA":3.2,"jitterP":0.055},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":945},"target":{"kind":"win"},"spots":[{"x":840},{"x":1015},{"x":870},{"x":1155},{"x":900}]},
  {"id":72,"name":"Power Move","rounds":5,"ai":{"make":0.615,"thinkMin":800,"thinkMax":1250,"jitterA":3.15,"jitterP":0.054},"handicap":{"player":1,"bot":2},"arena":{"label":"Neon Arena","threeX":940},"target":{"kind":"win"},"spots":[{"x":855},{"x":1030},{"x":885},{"x":1170},{"x":915}]},
  {"id":73,"name":"Center Stage","rounds":5,"ai":{"make":0.62,"thinkMin":800,"thinkMax":1250,"jitterA":3.1,"jitterP":0.054},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":935},"target":{"kind":"win"},"spots":[{"x":870},{"x":1045},{"x":900},{"x":1185},{"x":825}]},
  {"id":74,"name":"All Star","rounds":5,"ai":{"make":0.625,"thinkMin":800,"thinkMax":1250,"jitterA":3.05,"jitterP":0.053},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":930},"target":{"kind":"win"},"spots":[{"x":885},{"x":1060},{"x":915},{"x":1200},{"x":840}]},
  {"id":75,"name":"Pro Circuit","rounds":5,"ai":{"make":0.63,"thinkMin":800,"thinkMax":1250,"jitterA":3,"jitterP":0.052},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":950},"target":{"kind":"win"},"spots":[{"x":900},{"x":1070},{"x":825},{"x":1125},{"x":855}]},
  {"id":76,"name":"Elite Eight","rounds":5,"ai":{"make":0.635,"thinkMin":800,"thinkMax":1250,"jitterA":2.95,"jitterP":0.051},"handicap":{"player":1,"bot":2},"arena":{"label":"Neon Arena","threeX":945},"target":{"kind":"win"},"spots":[{"x":915},{"x":985},{"x":840},{"x":1140},{"x":870}]},
  {"id":77,"name":"Final Four","rounds":5,"ai":{"make":0.64,"thinkMin":800,"thinkMax":1250,"jitterA":2.9,"jitterP":0.05},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":940},"target":{"kind":"win"},"spots":[{"x":825},{"x":1000},{"x":855},{"x":1155},{"x":885}]},
  {"id":78,"name":"Semi Final","rounds":5,"ai":{"make":0.645,"thinkMin":800,"thinkMax":1250,"jitterA":2.85,"jitterP":0.05},"handicap":{"player":0,"bot":1},"arena":{"label":"Neon Arena","threeX":935},"target":{"kind":"win"},"spots":[{"x":840},{"x":1015},{"x":870},{"x":1170},{"x":900}]},
  {"id":79,"name":"Championship","rounds":5,"ai":{"make":0.65,"thinkMin":800,"thinkMax":1250,"jitterA":2.8,"jitterP":0.049},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":930},"target":{"kind":"win"},"spots":[{"x":855},{"x":1030},{"x":885},{"x":1185},{"x":915}]},
  {"id":80,"name":"Grand Final","rounds":5,"ai":{"make":0.655,"thinkMin":800,"thinkMax":1250,"jitterA":2.75,"jitterP":0.048},"handicap":{"player":2,"bot":2},"arena":{"label":"Arena Pro","threeX":950},"target":{"kind":"win"},"spots":[{"x":870},{"x":1045},{"x":900},{"x":1200},{"x":825}]},
  {"id":81,"name":"Street Legend","rounds":5,"ai":{"make":0.66,"thinkMin":800,"thinkMax":1250,"jitterA":2.7,"jitterP":0.047},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":945},"target":{"kind":"win"},"spots":[{"x":885},{"x":1060},{"x":915},{"x":1125},{"x":840}]},
  {"id":82,"name":"Gym Rat","rounds":5,"ai":{"make":0.665,"thinkMin":800,"thinkMax":1250,"jitterA":2.65,"jitterP":0.046},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":940},"target":{"kind":"win"},"spots":[{"x":900},{"x":1070},{"x":825},{"x":1140},{"x":855}]},
  {"id":83,"name":"Court King","rounds":5,"ai":{"make":0.67,"thinkMin":800,"thinkMax":1250,"jitterA":2.6,"jitterP":0.046},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":935},"target":{"kind":"win"},"spots":[{"x":915},{"x":985},{"x":840},{"x":1155},{"x":870}]},
  {"id":84,"name":"Rim Reaper","rounds":5,"ai":{"make":0.675,"thinkMin":800,"thinkMax":1250,"jitterA":2.55,"jitterP":0.045},"handicap":{"player":1,"bot":2},"arena":{"label":"Arena Pro","threeX":930},"target":{"kind":"win"},"spots":[{"x":825},{"x":1000},{"x":855},{"x":1170},{"x":885}]},
  {"id":85,"name":"Net Sniper","rounds":5,"ai":{"make":0.68,"thinkMin":800,"thinkMax":1250,"jitterA":2.5,"jitterP":0.044},"handicap":{"player":0,"bot":1},"arena":{"label":"Arena Pro","threeX":950},"target":{"kind":"win"},"spots":[{"x":840},{"x":1015},{"x":870},{"x":1185},{"x":900}]},
  {"id":86,"name":"Arc Angel","rounds":5,"ai":{"make":0.686,"thinkMin":700,"thinkMax":1100,"jitterA":2.44,"jitterP":0.044},"handicap":{"player":1,"bot":1},"arena":{"label":"Arena Pro","threeX":945},"target":{"kind":"win"},"spots":[{"x":900},{"x":915},{"x":985},{"x":840},{"x":855}]},
  {"id":87,"name":"Triple Crown","rounds":5,"ai":{"make":0.692,"thinkMin":700,"thinkMax":1100,"jitterA":2.38,"jitterP":0.043},"handicap":{"player":1,"bot":2},"arena":{"label":"Arena Pro","threeX":940},"target":{"kind":"win"},"spots":[{"x":915},{"x":825},{"x":1000},{"x":855},{"x":870}]},
  {"id":88,"name":"Back Court","rounds":5,"ai":{"make":0.698,"thinkMin":700,"thinkMax":1100,"jitterA":2.32,"jitterP":0.043},"handicap":{"player":1,"bot":1},"arena":{"label":"Arena Pro","threeX":935},"target":{"kind":"win"},"spots":[{"x":825},{"x":840},{"x":1015},{"x":870},{"x":885}]},
  {"id":89,"name":"Front Court","rounds":5,"ai":{"make":0.704,"thinkMin":700,"thinkMax":1100,"jitterA":2.26,"jitterP":0.042},"handicap":{"player":1,"bot":1},"arena":{"label":"Arena Pro","threeX":930},"target":{"kind":"win"},"spots":[{"x":840},{"x":855},{"x":1030},{"x":885},{"x":900}]},
  {"id":90,"name":"Full Pressure","rounds":5,"ai":{"make":0.71,"thinkMin":700,"thinkMax":1100,"jitterA":2.2,"jitterP":0.041},"handicap":{"player":2,"bot":2},"arena":{"label":"Arena Pro","threeX":950},"target":{"kind":"win"},"spots":[{"x":855},{"x":870},{"x":1045},{"x":900},{"x":915}]},
  {"id":91,"name":"Sudden Death","rounds":5,"ai":{"make":0.716,"thinkMin":700,"thinkMax":1100,"jitterA":2.14,"jitterP":0.04},"handicap":{"player":1,"bot":1},"arena":{"label":"Arena Pro","threeX":945},"target":{"kind":"win"},"spots":[{"x":870},{"x":885},{"x":1060},{"x":915},{"x":825}]},
  {"id":92,"name":"Overtime","rounds":5,"ai":{"make":0.722,"thinkMin":700,"thinkMax":1100,"jitterA":2.08,"jitterP":0.039},"handicap":{"player":1,"bot":1},"arena":{"label":"Championship","threeX":940},"target":{"kind":"win"},"spots":[{"x":885},{"x":900},{"x":1070},{"x":825},{"x":840}]},
  {"id":93,"name":"Double OT","rounds":6,"ai":{"make":0.728,"thinkMin":700,"thinkMax":1100,"jitterA":2.02,"jitterP":0.039},"handicap":{"player":1,"bot":2},"arena":{"label":"Championship","threeX":935},"target":{"kind":"win"},"spots":[{"x":900},{"x":915},{"x":985},{"x":840},{"x":855},{"x":870}]},
  {"id":94,"name":"Last Shot","rounds":6,"ai":{"make":0.734,"thinkMin":700,"thinkMax":1100,"jitterA":1.96,"jitterP":0.038},"handicap":{"player":1,"bot":1},"arena":{"label":"Championship","threeX":930},"target":{"kind":"win"},"spots":[{"x":915},{"x":825},{"x":1000},{"x":855},{"x":870},{"x":885}]},
  {"id":95,"name":"Final Buzzer","rounds":6,"ai":{"make":0.74,"thinkMin":700,"thinkMax":1100,"jitterA":1.9,"jitterP":0.037},"handicap":{"player":2,"bot":1},"arena":{"label":"Championship","threeX":950},"target":{"kind":"win"},"spots":[{"x":825},{"x":840},{"x":1015},{"x":870},{"x":885},{"x":900}]},
  {"id":96,"name":"Match Point","rounds":6,"ai":{"make":0.746,"thinkMin":700,"thinkMax":1100,"jitterA":1.84,"jitterP":0.036},"handicap":{"player":1,"bot":2},"arena":{"label":"Championship","threeX":945},"target":{"kind":"win"},"spots":[{"x":840},{"x":855},{"x":1030},{"x":885},{"x":900},{"x":915}]},
  {"id":97,"name":"Game Winner","rounds":6,"ai":{"make":0.752,"thinkMin":700,"thinkMax":1100,"jitterA":1.78,"jitterP":0.035},"handicap":{"player":1,"bot":1},"arena":{"label":"Championship","threeX":940},"target":{"kind":"win"},"spots":[{"x":855},{"x":870},{"x":1045},{"x":900},{"x":915},{"x":825}]},
  {"id":98,"name":"Clutch King","rounds":6,"ai":{"make":0.758,"thinkMin":700,"thinkMax":1100,"jitterA":1.72,"jitterP":0.035},"handicap":{"player":1,"bot":1},"arena":{"label":"Championship","threeX":935},"target":{"kind":"win"},"spots":[{"x":870},{"x":885},{"x":1060},{"x":915},{"x":825},{"x":840}]},
  {"id":99,"name":"Legend Mode","rounds":6,"ai":{"make":0.764,"thinkMin":700,"thinkMax":1100,"jitterA":1.66,"jitterP":0.034},"handicap":{"player":1,"bot":2},"arena":{"label":"Championship","threeX":930},"target":{"kind":"win"},"spots":[{"x":885},{"x":900},{"x":1070},{"x":825},{"x":840},{"x":855}]},
  {"id":100,"name":"Hall of Fame","rounds":6,"ai":{"make":0.77,"thinkMin":700,"thinkMax":1100,"jitterA":1.6,"jitterP":0.033},"handicap":{"player":2,"bot":1},"arena":{"label":"Championship","threeX":950},"target":{"kind":"win"},"spots":[{"x":900},{"x":915},{"x":985},{"x":840},{"x":855},{"x":870}]}
];

function toLevel(entry: LegacyLevel): BasketballLevel {
  return {
    name: entry.name,
    rounds: entry.rounds,
    ai: { ...entry.ai },
    handicap: { ...entry.handicap },
    arena: { ...entry.arena },
    target: { kind: "win" },
    spots: entry.spots.map((spot) => ({ x: spot.x })),
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

const round3 = (value: number): number => Math.round(value * 1000) / 1000;
const round2 = (value: number): number => Math.round(value * 100) / 100;

/**
 * Legacy endless generator, ported 1:1: difficulty grows slowly, spots are
 * chosen in bands and verified solvable with the shared physics.
 */
export function generateEndlessLevel(levelNum: number): BasketballLevel {
  const num = Math.max(CAMPAIGN_LEVELS + 1, Math.floor(levelNum));
  const n = num - CAMPAIGN_LEVELS;
  const random = mulberry32((num * 2654435761) >>> 0);
  const rounds = n < 20 ? 5 : 6;
  const make = clamp(0.72 + n * 0.002, 0.72, 0.9);
  const thinkMin = Math.max(520, 760 - n * 4);
  const thinkMax = Math.max(820, 1150 - n * 5);
  const jitterA = Math.max(0.8, 2.2 - n * 0.02);
  const jitterP = Math.max(0.015, 0.04 - n * 0.0004);
  const arenas = [
    "Street Court",
    "School Gym",
    "Rooftop",
    "Beachside",
    "Downtown",
    "Neon Arena",
    "Arena Pro",
    "Championship",
  ];
  const arenaIndex = Math.floor(random() * arenas.length);
  const arena: BasketballArena = {
    label: `${arenas[arenaIndex] ?? arenas[0]} +${n}`,
    threeX: 930 + Math.floor(random() * 5) * 5,
  };
  const spots: BasketballSpot[] = [];
  for (let index = 0; index < rounds; index += 1) {
    const band = BANDS[Math.floor(random() * 3)] ?? BANDS[0];
    let x = band.lo + Math.floor(random() * (band.hi - band.lo + 1));
    for (let attempt = 0; attempt < 8 && !findSolution(x); attempt += 1) {
      x = clamp(x + (random() < 0.5 ? -12 : 12), band.lo, band.hi);
    }
    if (!findSolution(x)) x = Math.round((band.lo + band.hi) / 2);
    spots.push({ x });
  }
  const botStart = n % 5 === 0 ? 2 : n % 3 === 0 ? 1 : 0;
  const playerStart = n % 7 === 0 ? 1 : 0;
  return {
    name: `Endless ${n}`,
    rounds,
    ai: {
      make: round3(make),
      thinkMin,
      thinkMax,
      jitterA: round2(jitterA),
      jitterP: round3(jitterP),
    },
    handicap: { player: playerStart, bot: botStart },
    arena,
    target: { kind: "win" },
    spots,
    endless: true,
  };
}

export const basketballShotCampaign: LevelCampaign<BasketballLevel> = {
  gameId: "basketball-shot",
  levels: staticLevels("basketball-shot", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `basketball-shot-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

/** Level tuning by 1-based index: static campaign first, generator after. */
export function levelConfig(index: number): BasketballLevel {
  return getLevel(
    basketballShotCampaign,
    clamp(Math.floor(index), 1, Number.MAX_SAFE_INTEGER),
  ).data;
}

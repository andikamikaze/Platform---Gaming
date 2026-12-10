/*
 * Campaign data for Bubble Shooter.
 *
 * Levels 1-100 are the legacy handcrafted table from Gaming/bubble-shooter.js
 * (same order, maps, targets, move limits and row cadence), extracted
 * programmatically so no map row is retyped by hand. Level 101+ uses the
 * legacy deterministic endless generator, seeded by level index.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { PuzzleLevelData } from "../../engine/levels/categories/puzzle";
import type { LevelCampaign } from "../../engine/levels/types";
import { COLS_A, COLS_B, type BubbleTarget, type LevelRules, createSeededRandom, nextRandom } from "./logic";

export const CAMPAIGN_LEVELS = 100;

export interface BubbleShooterLevel extends PuzzleLevelData, LevelRules {
  name: string;
  endless?: boolean;
}

interface LegacyLevelDef {
  id: number;
  name: string;
  map: string[];
  target: BubbleTarget;
  moveLimit: number | null;
  newRowEvery: number;
}

/* Extracted verbatim from the legacy LEVELS table. */
const LEGACY_LEVELS: LegacyLevelDef[] = [
  { id: 1, name: "Prism", map: ["RBGYPRBGYR", "RBGYPRBGY", "RBGYPRBGYR", "RBGYPRBGY", "RBGYPRBGYR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 2, name: "Columns", map: ["RBGYRBGYRB", "BGYRBGYRB", "GYRBGYRBRB", "YRBGYRBRB", "RBGYRBRBGY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 3, name: "Bloom", map: ["RGRGRGRGRG", "GRGRGRGRG", "BYBYBYBYBY", "YBYBYBYBY", "RGRGRGRGRG"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 4, name: "Sunrise", map: ["RRBBGGYYPP", "RRBBGGYYP", "RRBBGGYYPP", "RRBBGGYYP", "RRBBGGYYPP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 5, name: "Lagoon", map: ["RBGYPRBGYP", "BGYPRBGYP", "GYPRBGYPRB", "YPRBGYPRB", "PRBGYPRBGY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 6, name: "Candy Bars", map: ["RPYGBRBGYP", "PYGBRBGYP", "RPYGBRBGYP", "PYGBRBGYP", "RPYGBRBGYP", "PYGBRBGYP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 7, name: "Chevron", map: [".RBBGGYYP.", "BBGGYYPPR", "RRBBGGYYPP", "BBGGYYPPR", "RRBBGGYYPP", "BBGGYYPPR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 8, name: "Orchard", map: ["RBBGGYYPPR", "RBBGGYYPP", "BBGGYYPPRR", "BBGGYYPPR", "BGGYYPPRRB", "BGGYYPPRR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 9, name: "Harbor", map: ["RRBBGGYYPP", "BBGGYYPPR", "GGYYPPRRBB", "YYPPRRBBG", "PPRRBBGGYY", "RRBBGGYYP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 10, name: "Gateway", map: [".BGYPRBGY.", "YPRBGYPRB", "BGYPRBGYPR", "PRBGYPRBG", "GYPRBGYPRB", "RBGYPRBGY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 11, name: "Ripple", map: ["PYGBRRBGYP", "PYGBRBGYP", "RPYGBBGYPR", "RPYGBGYPR", "BRPYGGYPRB", "BRPYGYPRB"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 12, name: "Trellis", map: ["RBGYPPYGBR", "BGYPRYGBR", "GYPRBGBRPY", "YPRBGBRPY", "PRBGYRPYGB", "RBGYPPYGB"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 13, name: "Basket", map: ["RRRBBGGYYP", "RBBGGYYPR", "BGGYYPRRRB", "GYYPRRRBB", "YPRRRBBGGY", "RRRBBGGYY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 14, name: "Beacon", map: ["RBGRBGYPYP", "GRBGYPYPR", "GRBGYPYPRB", "YPYPRBGRB", "BGYPYPRBGR", "RBGRBGYPY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 15, name: "Mosaic", map: ["RBGYPRBGYP", "RBGYPRBGY", "BGYPRBGYPR", "BGYPRBGYP", "GYPRBGYPRB", "GYPRBGYPR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 16, name: "Zigzag", map: ["RBGYPRBGYP", "GYPRBGYPR", "RBGYPRBGYP", "GYPRBGYPR", "RBGYPRBGYP", "GYPRBGYPR", "RBGYPRBGYP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 17, name: "Lattice", map: [".BGYPPYGB.", "BGYPPYGBR", "GYPPYGBRRB", "YPPYGBRRB", "PPYGBRRBGY", "PYGBRRBGY", "YGBRRBGYPP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 7 },
  { id: 18, name: "Petals", map: ["RRBGGYPPYB", "GGYPPYBRR", "PPYBRRBGGY", "BRRBGGYPP", "BGGYPPYBRR", "YPPYBRRBG", "YBRRBGGYPP"], target: {"type":"clear"}, moveLimit: 55, newRowEvery: 7 },
  { id: 19, name: "Crown", map: ["RRBBGGYYPP", "BBGGYYPPR", "GGYYPPRRBB", "YYPPRRBBG", "PPRRBBGGYY", "RRBBGGYYP", "BBGGYYPPRR"], target: {"type":"clear"}, moveLimit: 55, newRowEvery: 7 },
  { id: 20, name: "Pinwheel", map: [".BPPBRBPP.", "BGRRGBGRR", "GYBBYGYBBY", "YPGGPYPGG", "PRYYRPRYYR", "RBPPBRBPP", "BGRRGBGRRG"], target: {"type":"clear"}, moveLimit: 55, newRowEvery: 7 },
  { id: 21, name: "Dunes", map: ["YRBGPYRBGY", "YRBGPYRBG", "YRBGPYRBGY", "YRBGPYRBG", "YRBGPYRBGY", "YRBGPYRBG", "YRBGPYRBGY"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 6 },
  { id: 22, name: "Quilt", map: ["YRBGYRBGYR", "RBGYRBGYR", "BGYRBGYRYR", "GYRBGYRYR", "YRBGYRYRBG", "RBGYRYRBG", "BGYRYRBGYR"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 6 },
  { id: 23, name: "Temple", map: ["YBYBYBYBYB", "BYBYBYBYB", "RGRGRGRGRG", "GRGRGRGRG", "YBYBYBYBYB", "BYBYBYBYB", "RGRGRGRGRG"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 6 },
  { id: 24, name: "Cascade", map: ["YYRRBBGGPP", "YYRRBBGGP", "YYRRBBGGPP", "YYRRBBGGP", "YYRRBBGGPP", "YYRRBBGGP", "YYRRBBGGPP"], target: {"type":"clear"}, moveLimit: null, newRowEvery: 6 },
  { id: 25, name: "Orbit", map: ["YRBGPYRBGP", "RBGPYRBGP", "BGPYRBGPYR", "GPYRBGPYR", "PYRBGPYRBG", "YRBGPYRBG", "RBGPYRBGPY"], target: {"type":"score","value":2750}, moveLimit: 50, newRowEvery: 6 },
  { id: 26, name: "Ember", map: ["YPGBRYRBGP", "PGBRYRBGP", "YPGBRYRBGP", "PGBRYRBGP", "YPGBRYRBGP", "PGBRYRBGP", "YPGBRYRBGP"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 27, name: "Frost", map: [".YRRBBGGP.", "RRBBGGPPY", "YYRRBBGGPP", "RRBBGGPPY", "YYRRBBGGPP", "RRBBGGPPY", "YYRRBBGGPP"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 28, name: "Garden", map: ["YRRBBGGPPY", "YRRBBGGPP", "RRBBGGPPYY", "RRBBGGPPY", "RBBGGPPYYR", "RBBGGPPYY", "BBGGPPYYRR"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 29, name: "Delta", map: ["YYRRBBGGPP", "RRBBGGPPY", "BBGGPPYYRR", "GGPPYYRRB", "PPYYRRBBGG", "YYRRBBGGP", "RRBBGGPPYY"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 30, name: "Pyramid", map: [".RBGPYRBG.", "GPYR.GPYR", "RBGPYRBGPY", "PYRBGPYRB", "BGPYRBGPYR", "YRBGPYRBG", "GPYRBGPYRB"], target: {"type":"clear"}, moveLimit: 50, newRowEvery: 6 },
  { id: 31, name: "Lantern", map: ["PGBRYYRBGP", "PGBRYRBGP", "YPGBRRBGPY", "YPGBRBGPY", "RYPGBBGPYR", "RYPGBGPYR", "BRYPGGPYRB"], target: {"type":"clear"}, moveLimit: 48, newRowEvery: 6 },
  { id: 32, name: "Coral", map: ["YRBGPPGBRY", "RBGPYGBRY", "BGPYRBRYPG", "GPYRBRYPG", "PYRBGYPGBR", "YRBGPPGBR", "RBGPYGBRYP"], target: {"type":"clear"}, moveLimit: 48, newRowEvery: 6 },
  { id: 33, name: "Aurora", map: ["YYYRRBBGGP", "YRRBBGGPY", "RBBGGPYYYR", "BGGPYYYRR", "GPYYYRRBBG", "YYYRRBBGG", "YRRBBGGPYY"], target: {"type":"clear"}, moveLimit: 48, newRowEvery: 6 },
  { id: 34, name: "Ribbons", map: ["YRBYRBGPGP", "BYRBGPGPY", "BYRBGPGPYR", "GPGPYRBYR", "RBGPGPYRBY", "YRBYRBGPG", "GPGPYRBYRB"], target: {"type":"clear"}, moveLimit: 48, newRowEvery: 6 },
  { id: 35, name: "Citadel", map: ["YRBGPYRBGP", "YRBG.YRBG", "RBGPYRBGPY", "RBGPYRBGP", "BGPYRBGPYR", "BGPYRBGPY", "GPYRBGPYRB"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 36, name: "Meadow", map: ["YRBGPYRBGP", "BGPYRBGPY", "YRBGPYRBGP", "BGPYRBGPY", "YRBGPYRBGP", "BGPYRBGPY", "YRBGPYRBGP", "BGPYRBGPY"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 37, name: "Comet", map: [".RBGPPGBR.", "RBGPPGBRY", "BGPPGBRYYR", "GPPGBRYYR", "PPGBRYYRBG", "PGBRYYRBG", "GBRYYRBGPP", "BRYYRBGPP"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 38, name: "Tapestry", map: ["YYRBBGPPGR", "BBGPPGRYY", "PPGRYYRBBG", "RYYRBBGPP", "RBBGPPGRYY", "GPPGRYYRB", "GRYYRBBGPP", "YRBBGPPGR"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 39, name: "Harlequin", map: ["YYRRBBGGPP", "RRBBGGPPY", "BBGGPPYYRR", "GGPPYYRRB", "PPYYRRBBGG", "YYRRBBGGP", "RRBBGGPPYY", "BBGGPPYYR"], target: {"type":"clear"}, moveLimit: 47, newRowEvery: 6 },
  { id: 40, name: "Summit", map: [".RPPRYRPP.", "RBYY.RBYY", "BGRRGBGRRG", "GPBBPGPBB", "PYGGYPYGGY", "YRPPRYRPP", "RBYYBRBYYB", "BGRRGBGRR"], target: {"type":"clear"}, moveLimit: 46, newRowEvery: 6 },
  { id: 41, name: "Terrace", map: ["GYRBPGYRBG", "GYRBPGYRB", "GYRBPGYRBG", "GYRBPGYRB", "GYRBPGYRBG", "GYRBPGYRB", "GYRBPGYRBG", "GYRBPGYRB"], target: {"type":"clear"}, moveLimit: 44, newRowEvery: 6 },
  { id: 42, name: "Vortex", map: ["GYRBGYRBGY", "YRBGYRBGY", "RBGYRBGYGY", "BGYRBGYGY", "GYRBGYGYRB", "YRBGYGYRB", "RBGYGYRBGY", "BGYGYRBGY"], target: {"type":"clear"}, moveLimit: 44, newRowEvery: 6 },
  { id: 43, name: "Canopy", map: ["GRGRGRGRGR", "RGRGRGRGR", "YBYBYBYBYB", "BYBYBYBYB", "GRGRGRGRGR", "RGRGRGRGR", "YBYBYBYBYB", "BYBYBYBYB"], target: {"type":"clear"}, moveLimit: 44, newRowEvery: 6 },
  { id: 44, name: "Marina", map: ["GGYYRRBBPP", "GGYYRRBBP", "GGYYRRBBPP", "GGYYRRBBP", "GGYYRRBBPP", "GGYYRRBBP", "GGYYRRBBPP", "GGYYRRBBP"], target: {"type":"clear"}, moveLimit: 44, newRowEvery: 6 },
  { id: 45, name: "Saffron", map: ["GYRBPGYRBP", "YRBP.YRBP", "RBPGYRBPGY", "BPGYRBPGY", "PGYRBPGYRB", "GYRBPGYRB", "YRBPGYRBPG", "RBPGYRBPG"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 46, name: "Glacier", map: ["GPBRYGYRBP", "PBRYGYRBP", "GPBRYGYRBP", "PBRYGYRBP", "GPBRYGYRBP", "PBRYGYRBP", "GPBRYGYRBP", "PBRYGYRBP"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 47, name: "Bamboo", map: [".GYYRRBBP.", "YYRRBBPPG", "GGYYRRBBPP", "YYRRBBPPG", "GGYYRRBBPP", "YYRRBBPPG", "GGYYRRBBPP", "YYRRBBPPG"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 48, name: "Mirage", map: ["GYYRRBBPPG", "GYYRRBBPP", "YYRRBBPPGG", "YYRRBBPPG", "YRRBBPPGGY", "YRRBBPPGG", "RRBBPPGGYY", "RRBBPPGGY"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 49, name: "Pagoda", map: ["GGYYRRBBPP", "YYRRBBPPG", "RRBBPPGGYY", "BBPPGGYYR", "PPGGYYRRBB", "GGYYRRBBP", "YYRRBBPPGG", "RRBBPPGGY"], target: {"type":"clear"}, moveLimit: 43, newRowEvery: 6 },
  { id: 50, name: "Fortress", map: [".YRBPGYRB.", "BPGY.BPGY", "YRBPGYRBPG", "PGYRBPGYR", "RBPGYRBPGY", "GYRBPGYRB", "BPGYRBPGYR", "YRBPGYRBP"], target: {"type":"score","value":3500}, moveLimit: 42, newRowEvery: 6 },
  { id: 51, name: "Nebula", map: ["PBRYGGYRBP", "PBRYGYRBP", "GPBRYYRBPG", "GPBRYRBPG", "YGPBRRBPGY", "YGPBRBPGY", "RYGPBBPGYR", "RYGPBPGYR"], target: {"type":"clear"}, moveLimit: 42, newRowEvery: 6 },
  { id: 52, name: "Wreath", map: ["GYRBPPBRYG", "YRBPGBRYG", "RBPGYRYGPB", "BPGYRYGPB", "PGYRBGPBRY", "GYRBPPBRY", "YRBPGBRYGP", "RBPGYRYGP"], target: {"type":"clear"}, moveLimit: 42, newRowEvery: 6 },
  { id: 53, name: "Sunburst", map: ["GGGYYRRBBP", "GYYRRBBPG", "YRRBBPGGGY", "RBBPGGGYY", "BPGGGYYRRB", "GGGYYRRBB", "GYYRRBBPGG", "YRRBBPGGG"], target: {"type":"clear"}, moveLimit: 42, newRowEvery: 6 },
  { id: 54, name: "Cavern", map: ["GYRGYRBPBP", "RGYRBPBPG", "RGYRBPBPGY", "BPBPGYRGY", "YRBPBPGYRG", "GYRGYRBPB", "BPBPGYRGYR", "YRBPBPGYR"], target: {"type":"clear"}, moveLimit: 42, newRowEvery: 6 },
  { id: 55, name: "Plaza", map: ["GYRBPGYRBP", "GYRB.GYRB", "YRBPGYRBPG", "YRBPGYRBP", "RBPGYRBPGY", "RBPGYRBPG", "BPGYRBPGYR", "BPGYRBPGY"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 56, name: "Grove", map: ["GYRBPGYRBP", "RBPGYRBPG", "GYRBPGYRBP", "RBPGYRBPG", "GYRBPGYRBP", "RBPGYRBPG", "GYRBPGYRBP", "RBPGYRBPG", "GYRBPGYRBP"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 57, name: "Monsoon", map: [".YRBPPBRY.", "YRBPPBRYG", "RBPPBRYGGY", "BPPBRYGGY", "PPBRYGGYRB", "PBRYGGYRB", "BRYGGYRBPP", "RYGGYRBPP", "YGGYRBPPBR"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 58, name: "Bastion", map: ["GGYRRBPPBY", "RRBPPBYGG", "PPBYGGYRRB", "YGGYRRBPP", "YRRBPPBYGG", "BPPBYGGYR", "BYGGYRRBPP", "GYRRBPPBY", "RBPPBYGGYR"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 59, name: "Spire", map: ["GGYYRRBBPP", "YYRRBBPPG", "RRBBPPGGYY", "BBPPGGYYR", "PPGGYYRRBB", "GGYYRRBBP", "YYRRBBPPGG", "RRBBPPGGY", "BBPPGGYYRR"], target: {"type":"clear"}, moveLimit: 41, newRowEvery: 6 },
  { id: 60, name: "Horizon", map: [".YPPYGYPP.", "YRGG.YRGG", "RBYYBRBYYB", "BPRRPBPRR", "PGBBGPGBBG", "GYPPYGYPP", "YRGGRYRGGR", "RBYYBRBYY", "B.RRPBPR.P"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 6 },
  { id: 61, name: "Lagoon II", map: ["BGYRPBGYRB", "BGYRPBGYR", "BGYRPBGYRB", "BGYRPBGYR", "BGYRPBGYRB", "BGYRPBGYR", "BGYRPBGYRB", "BGYRPBGYR", "BGYRPBGYRB"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 5 },
  { id: 62, name: "Prism II", map: ["BGYRBGYRBG", "GYRBGYRBG", "YRBGYRBGBG", "RBGYRBGBG", "BGYRBGBGYR", "GYRBGBGYR", "YRBGBGYRBG", "RBGBGYRBG", "BGBGYRBGYR"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 5 },
  { id: 63, name: "Chevron II", map: ["BYBYBYBYBY", "YBYBYBYBY", "GRGRGRGRGR", "RGRGRGRGR", "BYBYBYBYBY", "YBYBYBYBY", "GRGRGRGRGR", "RGRGRGRGR", "BYBYBYBYBY"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 5 },
  { id: 64, name: "Orchard II", map: ["BBGGYYRRPP", "BBGGYYRRP", "BBGGYYRRPP", "BBGGYYRRP", "BBGGYYRRPP", "BBGGYYRRP", "BBGGYYRRPP", "BBGGYYRRP", "B.GGYYRR.P"], target: {"type":"clear"}, moveLimit: 40, newRowEvery: 5 },
  { id: 65, name: "Harbor II", map: ["BGYRPBGYRP", "GYRP.GYRP", "YRPBGYRPBG", "RPBGYRPBG", "PBGYRPBGYR", "BGYRPBGYR", "GYRPBGYRPB", "YRPBGYRPB", "RPBGYRPBGY"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 66, name: "Mosaic II", map: ["BPRYGBGYRP", "PRYGBGYRP", "BPRYGBGYRP", "PRYGBGYRP", "BPRYGBGYRP", "PRYGBGYRP", "BPRYGBGYRP", "PRYGBGYRP", "BPRYGBGYRP"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 67, name: "Pinwheel II", map: [".BGGYYRRP.", "GGYYRRPPB", "BBGGYYRRPP", "GGYYRRPPB", "BBGGYYRRPP", "GGYYRRPPB", "BBGGYYRRPP", "GGYYRRPPB", "BBGGYYRRPP"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 68, name: "Cascade II", map: ["BGGYYRRPPB", "BGGYYRRPP", "GGYYRRPPBB", "GGYYRRPPB", "GYYRRPPBBG", "GYYRRPPBB", "YYRRPPBBGG", "YYRRPPBBG", "Y.RPPBBG.Y"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 69, name: "Aurora II", map: ["BBGGYYRRPP", "GGYYRRPPB", "YYRRPPBBGG", "RRPPBBGGY", "PPBBGGYYRR", "BBGGYYRRP", "GGYYRRPPBB", "YYRRPPBBG", "RRPPBBGGYY"], target: {"type":"clear"}, moveLimit: 39, newRowEvery: 5 },
  { id: 70, name: "Citadel II", map: [".GYRPBGYR.", "RPBG.RPBG", "GYRPBGYRPB", "PBGYRPBGY", "YRPBGYRPBG", "BGYRPBGYR", "RPBGYRPBGY", "GYRPBGYRP", "PBGYRPBGYR"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 71, name: "Comet II", map: ["PRYGBBGYRP", "PRYGBGYRP", "BPRYGGYRPB", "BPRYGYRPB", "GBPRYYRPBG", "GBPRYRPBG", "YGBPRRPBGY", "YGBPRPBGY", "RYGBPPBGYR"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 72, name: "Terrace II", map: ["BGYRPPRYGB", "GYRPBRYGB", "YRPBGYGBPR", "RPBGYGBPR", "PBGYRBPRYG", "BGYRPPRYG", "GYRPBRYGBP", "YRPBGYGBP", "R.BGYGBP.Y"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 73, name: "Canopy II", map: ["BBBGGYYRRP", "BGGYYRRPB", "GYYRRPBBBG", "YRRPBBBGG", "RPBBBGGYYR", "BBBGGYYRR", "BGGYYRRPBB", "GYYRRPBBB", "YRRPBBBGGY"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 74, name: "Marina II", map: ["BGYBGYRPRP", "YBGYRPRPB", "YBGYRPRPBG", "RPRPBGYBG", "GYRPRPBGYB", "BGYBGYRPR", "RPRPBGYBGY", "GYRPRPBGY", "RPBGYBGYRP"], target: {"type":"clear"}, moveLimit: 38, newRowEvery: 5 },
  { id: 75, name: "Glacier II", map: ["BGYRPBGYRP", "BGYR.BGYR", "GYRPBGYRPB", "GYRPBGYRP", "YRPBGYRPBG", "YRPBGYRPB", "RPBGYRPBGY", "RPBGYRPBG", "PBGYRPBGYR"], target: {"type":"score","value":4250}, moveLimit: 37, newRowEvery: 5 },
  { id: 76, name: "Pagoda II", map: ["BGYRPBGYRP", "YRPBGYRPB", "BGYRPBGYRP", "YRPBGYRPB", "BGYRPBGYRP", "YRPBGYRPB", "BGYRPBGYRP", "YRPBGYRPB", "BGYRPBGYRP", "Y.PBGYR.B"], target: {"type":"clear"}, moveLimit: 37, newRowEvery: 5 },
  { id: 77, name: "Nebula II", map: [".GYRPPRYG.", "GYRPPRYGB", "YRPPRYGBBG", "RPPRYGBBG", "PPRYGBBGYR", "PRYGBBGYR", "RYGBBGYRPP", "YGBBGYRPP", "GBBGYRPPRY", "BBGYRPPRY"], target: {"type":"clear"}, moveLimit: 37, newRowEvery: 5 },
  { id: 78, name: "Sunburst II", map: ["BBGYYRPPRG", "YYRPPRGBB", "PPRGBBGYYR", "GBBGYYRPP", "GYYRPPRGBB", "RPPRGBBGY", "RGBBGYYRPP", "BGYYRPPRG", "YRPPRGBBGY", "PRGBBGYYR"], target: {"type":"clear"}, moveLimit: 37, newRowEvery: 5 },
  { id: 79, name: "Bastion II", map: ["BBGGYYRRPP", "GGYYRRPPB", "YYRRPPBBGG", "RRPPBBGGY", "PPBBGGYYRR", "BBGGYYRRP", "GGYYRRPPBB", "YYRRPPBBG", "RRPPBBGGYY", "PPBBGGYYR"], target: {"type":"clear"}, moveLimit: 37, newRowEvery: 5 },
  { id: 80, name: "Spire II", map: [".GPPGBGPP.", "GYBB.GYBB", "YRGGRYRGGR", "RPYYPRPYY", "PBRRBPBRRB", "BGPPGBGPP", "GYBBYGYBBY", "YRGGRYRGG", "RPYYPRPYYP", "P.RRBPB.R"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 81, name: "Grand Prism", map: ["PBRYGPBRYP", "PBRYGPBRY", "PBRYGPBRYP", "PBRYGPBRY", "PBRYGPBRYP", "PBRYGPBRY", "PBRYGPBRYP", "PBRYGPBRY", "PBRYGPBRYP", "PBRYGPBRY"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 82, name: "Grand Mosaic", map: ["PBRYPBRYPB", "BRYPBRYPB", "RYPBRYPBPB", "YPBRYPBPB", "PBRYPBPBRY", "BRYPBPBRY", "RYPBPBRYPB", "YPBPBRYPB", "PBPBRYPBRY", "BPBRYPBRY"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 83, name: "Grand Cascade", map: ["PRPRPRPRPR", "RPRPRPRPR", "BYBYBYBYBY", "YBYBYBYBY", "PRPRPRPRPR", "RPRPRPRPR", "BYBYBYBYBY", "YBYBYBYBY", "PRPRPRPRPR", "RPRPRPRPR"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 84, name: "Grand Aurora", map: ["PPBBRRYYGG", "PPBBRRYYG", "PPBBRRYYGG", "PPBBRRYYG", "PPBBRRYYGG", "PPBBRRYYG", "PPBBRRYYGG", "PPBBRRYYG", "PPBBRRYYGG", "P.BBRRY.G"], target: {"type":"clear"}, moveLimit: 36, newRowEvery: 5 },
  { id: 85, name: "Grand Citadel", map: ["PBRYGPBRYG", "BRYG.BRYG", "RYGPBRYGPB", "YGPBRYGPB", "GPBRYGPBRY", "PBRYGPBRY", "BRYGPBRYGP", "RYGPBRYGP", "YGPBRYGPBR", "GPBRYGPBR"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 86, name: "Grand Canopy", map: ["PGYRBPBRYG", "GYRBPBRYG", "PGYRBPBRYG", "GYRBPBRYG", "PGYRBPBRYG", "GYRBPBRYG", "PGYRBPBRYG", "GYRBPBRYG", "PGYRBPBRYG", "GYRBPBRYG"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 87, name: "Grand Glacier", map: [".PBBRRYYG.", "BBRRYYGGP", "PPBBRRYYGG", "BBRRYYGGP", "PPBBRRYYGG", "BBRRYYGGP", "PPBBRRYYGG", "BBRRYYGGP", "PPBBRRYYGG", "BBRRYYGGP"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 88, name: "Grand Nebula", map: ["PBBRRYYGGP", "PBBRRYYGG", "BBRRYYGGPP", "BBRRYYGGP", "BRRYYGGPPB", "BRRYYGGPP", "RRYYGGPPBB", "RRYYGGPPB", "RYYGGPPBBR", "R.YGGPP.B"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 89, name: "Grand Bastion", map: ["PPBBRRYYGG", "BBRRYYGGP", "RRYYGGPPBB", "YYGGPPBBR", "GGPPBBRRYY", "PPBBRRYYG", "BBRRYYGGPP", "RRYYGGPPB", "YYGGPPBBRR", "GGPPBBRRY"], target: {"type":"clear"}, moveLimit: 35, newRowEvery: 5 },
  { id: 90, name: "Grand Spire", map: [".BRYGPBRY.", "YGPB.YGPB", "BRYGPBRYGP", "GPBRYGPBR", "RYGPBRYGPB", "PBRYGPBRY", "YGPBRYGPBR", "BRYGPBRYG", "GPBRYGPBRY", "RYGPBRYGP"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 91, name: "Master Bloom", map: ["GYRBPPBRYG", "GYRBPBRYG", "PGYRBBRYGP", "PGYRBRYGP", "BPGYRRYGPB", "BPGYRYGPB", "RBPGYYGPBR", "RBPGYGPBR", "YRBPGGPBRY", "YRBPGPBRY"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 92, name: "Master Chevron", map: ["PBRYGGYRBP", "BRYGPYRBP", "RYGPBRBPGY", "YGPBRBPGY", "GPBRYPGYRB", "PBRYGGYRB", "BRYGPYRBPG", "RYGPBRBPG", "YGPBRBPGYR", "G.BRYPG.R"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 93, name: "Master Lattice", map: ["PPPBBRRYYG", "PBBRRYYGP", "BRRYYGPPPB", "RYYGPPPBB", "YGPPPBBRRY", "PPPBBRRYY", "PBBRRYYGPP", "BRRYYGPPP", "RYYGPPPBBR", "YGPPPBBRR"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 94, name: "Master Orbit", map: ["PBRPBRYGYG", "RPBRYGYGP", "RPBRYGYGPB", "YGYGPBRPB", "BRYGYGPBRP", "PBRPBRYGY", "YGYGPBRPBR", "BRYGYGPBR", "YGPBRPBRYG", "YGPBRPBRY"], target: {"type":"clear"}, moveLimit: 34, newRowEvery: 5 },
  { id: 95, name: "Master Summit", map: ["PBRYGPBRYG", "PBRY.PBRY", "BRYGPBRYGP", "BRYGPBRYG", "RYGPBRYGPB", "RYGPBRYGP", "YGPBRYGPBR", "YGPBRYGPB", "GPBRYGPBRY", "GPBRYGPBR"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 96, name: "Master Vortex", map: ["PBRYGPBRYG", "RYGPBRYGP", "PBRYGPBRYG", "RYGPBRYGP", "PBRYGPBRYG", "RYGPBRYGP", "PBRYGPBRYG", "RYGPBRYGP", "PBRYGPBRYG", "RYGPBRYGP", "P.RYGPBR.G"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 97, name: "Master Grove", map: [".BRYGGYRB.", "BRYGGYRBP", "RYGGYRBPPB", "YGGYRBPPB", "GGYRBPPBRY", "GYRBPPBRY", "YRBPPBRYGG", "RBPPBRYGG", "BPPBRYGGYR", "PPBRYGGYR", "PBRYGGYRBP"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 98, name: "Master Horizon", map: ["PPBRRYGGYB", "RRYGGYBPP", "GGYBPPBRRY", "BPPBRRYGG", "BRRYGGYBPP", "YGGYBPPBR", "YBPPBRRYGG", "PBRRYGGYB", "RYGGYBPPBR", "GYBPPBRRY", "PPBRRYGGYB"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 99, name: "Master Temple", map: ["PPBBRRYYGG", "BBRRYYGGP", "RRYYGGPPBB", "YYGGPPBBR", "GGPPBBRRYY", "PPBBRRYYG", "BBRRYYGGPP", "RRYYGGPPB", "YYGGPPBBRR", "GGPPBBRRY", "PPBBRRYYGG"], target: {"type":"clear"}, moveLimit: 33, newRowEvery: 5 },
  { id: 100, name: "Finale", map: [".BGGBPBGG.", "BRPP.BRPP", "RYBBYRYBBY", "YGRRGYGRR", "GPYYPGPYYP", "PBGGBPBGG", "BRPPRBRPPR", "RYBBYRYBB", "YGRRGYGRRG", "GPYYPGPYY", "P.GGBPBG.B"], target: {"type":"clear"}, moveLimit: 30, newRowEvery: 5 }
];

function toLevel(entry: LegacyLevelDef): BubbleShooterLevel {
  return {
    name: entry.name,
    map: [...entry.map],
    target: entry.target.type === "score" ? { type: "score", value: entry.target.value } : { type: "clear" },
    moveLimit: entry.moveLimit,
    newRowEvery: entry.newRowEvery,
    objective: entry.target.type === "score" ? { type: "target-score", target: entry.target.value } : { type: "clear" },
    ...(entry.moveLimit !== null ? { limits: { moves: entry.moveLimit } } : {}),
  };
}

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

/**
 * Deterministic colour-stream seed per level. Kept out of the level payload
 * so the legacy table stays byte-identical in shape.
 */
export function levelSeed(index: number): number {
  return (0x9e3779b9 ^ Math.imul(Math.max(1, Math.floor(index)), 0x85ebca6b)) >>> 0;
}

const ENDLESS_PALETTES: readonly (readonly string[])[] = [
  ["R", "B", "G", "Y", "P"],
  ["Y", "R", "B", "G", "P"],
  ["G", "Y", "R", "B", "P"],
  ["B", "G", "Y", "R", "P"],
  ["P", "B", "R", "Y", "G"],
];

const ENDLESS_NAMES = [
  "Endless Orbit",
  "Endless Drift",
  "Endless Surge",
  "Endless Bloom",
  "Endless Spire",
  "Endless Rift",
  "Endless Nova",
  "Endless Tide",
] as const;

/** Ported legacy endless generator: deterministic layout for level 101+. */
export function generateEndlessLevel(n: number): BubbleShooterLevel {
  const index = Math.max(101, Math.floor(n));
  const tier = Math.max(1, index - CAMPAIGN_LEVELS);
  const rng = createSeededRandom(9000 + index * 97);
  const rows = Math.min(12, 9 + Math.floor(tier / 20));
  const newRowEvery = Math.max(4, 5 - Math.floor(tier / 60));
  const moveLimit = Math.max(24, 34 - Math.floor(tier / 8));
  const palette = ENDLESS_PALETTES[(index - 1) % ENDLESS_PALETTES.length] ?? ENDLESS_PALETTES[0] ?? ["R"];
  const name = `${ENDLESS_NAMES[(index - 1) % ENDLESS_NAMES.length] ?? "Endless"} ${index}`;
  const pattern = Math.floor(nextRandom(rng) * 5);
  const map: string[] = [];
  for (let r = 0; r < rows; r += 1) {
    const off = r % 2;
    const cols = off ? COLS_B : COLS_A;
    let line = "";
    for (let c = 0; c < cols; c += 1) {
      let ch: string;
      if (pattern === 0) ch = palette[(c + r) % 5] ?? "R";
      else if (pattern === 1) ch = palette[(c + Math.floor(r / 2)) % 5] ?? "R";
      else if (pattern === 2) ch = palette[((r % 2 === 0 ? c : c + 2) + r) % 5] ?? "R";
      else if (pattern === 3) ch = palette[(Math.floor(c / 2) + r) % 5] ?? "R";
      else ch = palette[(c * 2 + r) % 5] ?? "R";
      if (r === 0 && (c === 0 || c === cols - 1) && nextRandom(rng) < 0.35) ch = ".";
      if (r === 1 && c === Math.floor(cols / 2) && nextRandom(rng) < 0.25) ch = ".";
      line += ch;
    }
    map.push(line);
  }
  const scoreTarget = tier % 15 === 0;
  return {
    name,
    map,
    target: scoreTarget ? { type: "score", value: 3200 + tier * 20 } : { type: "clear" },
    moveLimit,
    newRowEvery,
    endless: true,
    objective: scoreTarget ? { type: "target-score", target: 3200 + tier * 20 } : { type: "clear" },
    limits: { moves: moveLimit },
  };
}

export const bubbleShooterCampaign: LevelCampaign<BubbleShooterLevel> = {
  gameId: "bubble-shooter",
  levels: staticLevels("bubble-shooter", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `bubble-shooter-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): BubbleShooterLevel {
  return getLevel(bubbleShooterCampaign, index).data;
}

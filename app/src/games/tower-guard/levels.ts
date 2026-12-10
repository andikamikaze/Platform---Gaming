/*
 * Campaign data for tower-guard. Levels 1-100 are the handcrafted LEVELS
 * table from Gaming/tower-guard.js (extracted verbatim, in legacy order);
 * 101+ reuses the legacy seeded endless generator.
 */
import { defineCampaign, getLevel, staticLevels } from "../../engine/levels/campaign";
import type {
  LevelCampaign,
  LevelEnvelope,
  LevelProblem,
  LevelValidator,
} from "../../engine/levels/types";
import {
  COLS,
  MAPS,
  ROWS,
  TOWERS,
  WAVES,
  applyAction,
  baseWaveDef,
  bestBuildOption,
  clamp,
  generateMap,
  geometryFor,
  mulberry32,
  newMatch,
  resolveMap,
  stepSim,
  waveCleared,
  waveIsCleared,
  type Coord,
  type TowerGuardLevelData,
  type WavePlanEntry,
} from "./logic";

export const GAME_ID = "tower-guard";
export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/tower-guard.js (LEVELS table). */
const LEGACY_LEVELS: readonly TowerGuardLevelData[] = [
    { id:1, name:"First Post", map:0, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":21,"speed":18.03,"gold":8,"spacingMs":1275,"runners":false,"tanks":false},
        {"count":5,"hp":29,"speed":19.5,"gold":9,"spacingMs":1255,"runners":false,"tanks":false},
        {"count":6,"hp":38,"speed":20.98,"gold":9,"spacingMs":1235,"runners":false,"tanks":false},
        {"count":7,"hp":47,"speed":22.45,"gold":10,"spacingMs":1215,"runners":false,"tanks":false},
        {"count":10,"hp":55,"speed":23.93,"gold":12,"spacingMs":1195,"runners":false,"tanks":false},
        {"count":11,"hp":64,"speed":25.41,"gold":13,"spacingMs":1175,"runners":false,"tanks":false},
        {"count":12,"hp":73,"speed":26.88,"gold":14,"spacingMs":1155,"runners":false,"tanks":false},
        {"count":13,"hp":81,"speed":28.36,"gold":15,"spacingMs":1135,"runners":false,"tanks":false},
    ] },
    { id:2, name:"Green Lane", map:1, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":21,"speed":18.18,"gold":8,"spacingMs":1270,"runners":false,"tanks":false},
        {"count":5,"hp":30,"speed":19.65,"gold":9,"spacingMs":1250,"runners":false,"tanks":false},
        {"count":6,"hp":38,"speed":21.13,"gold":9,"spacingMs":1230,"runners":false,"tanks":false},
        {"count":7,"hp":47,"speed":22.6,"gold":10,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":10,"hp":56,"speed":24.08,"gold":12,"spacingMs":1190,"runners":false,"tanks":false},
        {"count":11,"hp":64,"speed":25.56,"gold":13,"spacingMs":1170,"runners":false,"tanks":false},
        {"count":12,"hp":73,"speed":27.03,"gold":14,"spacingMs":1150,"runners":true,"tanks":false},
        {"count":13,"hp":82,"speed":28.51,"gold":15,"spacingMs":1130,"runners":true,"tanks":false},
    ] },
    { id:3, name:"Calm Bend", map:5, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":22,"speed":18.33,"gold":8,"spacingMs":1265,"runners":false,"tanks":false},
        {"count":5,"hp":30,"speed":19.8,"gold":9,"spacingMs":1245,"runners":false,"tanks":false},
        {"count":6,"hp":39,"speed":21.28,"gold":9,"spacingMs":1225,"runners":false,"tanks":false},
        {"count":7,"hp":48,"speed":22.75,"gold":10,"spacingMs":1205,"runners":false,"tanks":false},
        {"count":10,"hp":56,"speed":24.23,"gold":12,"spacingMs":1185,"runners":true,"tanks":false},
        {"count":11,"hp":65,"speed":25.71,"gold":13,"spacingMs":1165,"runners":true,"tanks":false},
        {"count":12,"hp":74,"speed":27.18,"gold":14,"spacingMs":1145,"runners":true,"tanks":false},
        {"count":14,"hp":82,"speed":28.66,"gold":15,"spacingMs":1125,"runners":true,"tanks":false},
    ] },
    { id:4, name:"Short Watch", map:3, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":22,"speed":17.88,"gold":8,"spacingMs":1260,"runners":false,"tanks":false},
        {"count":5,"hp":31,"speed":19.35,"gold":9,"spacingMs":1240,"runners":false,"tanks":false},
        {"count":6,"hp":39,"speed":20.83,"gold":9,"spacingMs":1220,"runners":false,"tanks":false},
        {"count":7,"hp":48,"speed":22.3,"gold":10,"spacingMs":1200,"runners":false,"tanks":false},
        {"count":10,"hp":57,"speed":23.78,"gold":12,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":11,"hp":65,"speed":25.26,"gold":13,"spacingMs":1160,"runners":true,"tanks":false},
        {"count":12,"hp":74,"speed":26.73,"gold":14,"spacingMs":1140,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.21,"gold":15,"spacingMs":1120,"runners":true,"tanks":true},
    ] },
    { id:5, name:"Frost Intro", map:6, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":20,"speed":18.03,"gold":8,"spacingMs":1255,"runners":false,"tanks":false},
        {"count":5,"hp":29,"speed":19.5,"gold":9,"spacingMs":1235,"runners":false,"tanks":false},
        {"count":6,"hp":37,"speed":20.98,"gold":11,"spacingMs":1215,"runners":false,"tanks":false},
        {"count":7,"hp":46,"speed":22.45,"gold":10,"spacingMs":1195,"runners":false,"tanks":false},
        {"count":10,"hp":55,"speed":23.93,"gold":12,"spacingMs":1175,"runners":false,"tanks":false},
        {"count":11,"hp":63,"speed":25.41,"gold":15,"spacingMs":1155,"runners":true,"tanks":false},
        {"count":12,"hp":72,"speed":26.88,"gold":14,"spacingMs":1135,"runners":true,"tanks":true},
        {"count":13,"hp":81,"speed":28.36,"gold":15,"spacingMs":1115,"runners":true,"tanks":true},
    ] },
    { id:6, name:"Twin Turns", map:2, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":21,"speed":18.18,"gold":8,"spacingMs":1250,"runners":false,"tanks":false},
        {"count":5,"hp":29,"speed":19.65,"gold":9,"spacingMs":1230,"runners":false,"tanks":false},
        {"count":6,"hp":38,"speed":21.13,"gold":9,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":7,"hp":47,"speed":22.6,"gold":10,"spacingMs":1190,"runners":true,"tanks":false},
        {"count":10,"hp":55,"speed":24.08,"gold":12,"spacingMs":1170,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.56,"gold":13,"spacingMs":1150,"runners":true,"tanks":false},
        {"count":12,"hp":73,"speed":27.03,"gold":14,"spacingMs":1130,"runners":true,"tanks":true},
        {"count":14,"hp":81,"speed":28.51,"gold":15,"spacingMs":1110,"runners":true,"tanks":true},
    ] },
    { id:7, name:"Open Yard", map:9, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":21,"speed":18.33,"gold":8,"spacingMs":1280,"runners":false,"tanks":false},
        {"count":5,"hp":30,"speed":19.8,"gold":9,"spacingMs":1260,"runners":false,"tanks":false},
        {"count":6,"hp":38,"speed":21.28,"gold":9,"spacingMs":1240,"runners":false,"tanks":false},
        {"count":7,"hp":47,"speed":22.75,"gold":10,"spacingMs":1220,"runners":true,"tanks":false},
        {"count":10,"hp":56,"speed":24.23,"gold":12,"spacingMs":1200,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.71,"gold":13,"spacingMs":1180,"runners":true,"tanks":false},
        {"count":12,"hp":73,"speed":27.18,"gold":14,"spacingMs":1160,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":28.66,"gold":15,"spacingMs":1140,"runners":true,"tanks":true},
    ] },
    { id:8, name:"Steady March", map:0, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":22,"speed":17.88,"gold":8,"spacingMs":1275,"runners":false,"tanks":false},
        {"count":5,"hp":30,"speed":19.35,"gold":9,"spacingMs":1255,"runners":false,"tanks":false},
        {"count":6,"hp":39,"speed":20.83,"gold":9,"spacingMs":1235,"runners":false,"tanks":false},
        {"count":7,"hp":48,"speed":22.3,"gold":10,"spacingMs":1215,"runners":true,"tanks":false},
        {"count":10,"hp":56,"speed":23.78,"gold":12,"spacingMs":1195,"runners":true,"tanks":false},
        {"count":11,"hp":65,"speed":25.26,"gold":13,"spacingMs":1175,"runners":true,"tanks":false},
        {"count":12,"hp":74,"speed":26.73,"gold":14,"spacingMs":1155,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":28.21,"gold":15,"spacingMs":1135,"runners":true,"tanks":true},
    ] },
    { id:9, name:"Bonus Gold", map:4, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":22,"speed":18.03,"gold":8,"spacingMs":1270,"runners":false,"tanks":false},
        {"count":5,"hp":31,"speed":19.5,"gold":9,"spacingMs":1250,"runners":false,"tanks":false},
        {"count":6,"hp":39,"speed":20.98,"gold":9,"spacingMs":1230,"runners":false,"tanks":false},
        {"count":7,"hp":48,"speed":22.45,"gold":10,"spacingMs":1210,"runners":true,"tanks":false},
        {"count":10,"hp":57,"speed":23.93,"gold":12,"spacingMs":1190,"runners":true,"tanks":false},
        {"count":11,"hp":65,"speed":25.41,"gold":13,"spacingMs":1170,"runners":true,"tanks":false},
        {"count":12,"hp":74,"speed":26.88,"gold":14,"spacingMs":1150,"runners":true,"tanks":true},
        {"count":14,"hp":83,"speed":28.36,"gold":15,"spacingMs":1130,"runners":true,"tanks":true},
    ] },
    { id:10, name:"Gate Drill", map:7, startGold:90, lives:16, wavePlan: [
        {"count":4,"hp":20,"speed":18.18,"gold":8,"spacingMs":1265,"runners":false,"tanks":false},
        {"count":5,"hp":29,"speed":19.65,"gold":9,"spacingMs":1245,"runners":false,"tanks":false},
        {"count":6,"hp":37,"speed":21.13,"gold":9,"spacingMs":1225,"runners":false,"tanks":false},
        {"count":7,"hp":46,"speed":22.6,"gold":10,"spacingMs":1205,"runners":true,"tanks":false},
        {"count":10,"hp":55,"speed":24.08,"gold":12,"spacingMs":1185,"runners":true,"tanks":false},
        {"count":12,"hp":69,"speed":25.56,"gold":13,"spacingMs":1165,"runners":true,"tanks":false},
        {"count":13,"hp":78,"speed":27.03,"gold":14,"spacingMs":1145,"runners":true,"tanks":true},
        {"count":14,"hp":87,"speed":28.51,"gold":15,"spacingMs":1125,"runners":true,"tanks":true},
    ] },
    { id:11, name:"River Walk", map:2, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":23,"speed":19.63,"gold":8,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":6,"hp":33,"speed":21.22,"gold":9,"spacingMs":1190,"runners":false,"tanks":false},
        {"count":7,"hp":43,"speed":22.8,"gold":9,"spacingMs":1170,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":24.39,"gold":10,"spacingMs":1150,"runners":true,"tanks":false},
        {"count":11,"hp":63,"speed":25.97,"gold":11,"spacingMs":1130,"runners":true,"tanks":true},
        {"count":12,"hp":73,"speed":27.55,"gold":12,"spacingMs":1110,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":29.14,"gold":13,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":14,"hp":92,"speed":30.72,"gold":14,"spacingMs":1070,"runners":true,"tanks":true},
    ] },
    { id:12, name:"Stone Steps", map:10, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":24,"speed":19.18,"gold":8,"spacingMs":1205,"runners":false,"tanks":false},
        {"count":6,"hp":34,"speed":20.77,"gold":9,"spacingMs":1185,"runners":false,"tanks":false},
        {"count":7,"hp":44,"speed":22.35,"gold":9,"spacingMs":1165,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":23.94,"gold":10,"spacingMs":1145,"runners":true,"tanks":false},
        {"count":11,"hp":63,"speed":25.52,"gold":11,"spacingMs":1125,"runners":true,"tanks":true},
        {"count":12,"hp":73,"speed":27.1,"gold":12,"spacingMs":1105,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.69,"gold":13,"spacingMs":1085,"runners":true,"tanks":true},
        {"count":15,"hp":93,"speed":30.27,"gold":14,"spacingMs":1065,"runners":true,"tanks":true},
    ] },
    { id:13, name:"Long Corner", map:5, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":24,"speed":19.33,"gold":8,"spacingMs":1200,"runners":false,"tanks":false},
        {"count":6,"hp":34,"speed":20.92,"gold":9,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":7,"hp":44,"speed":22.5,"gold":9,"spacingMs":1160,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":24.09,"gold":10,"spacingMs":1140,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.67,"gold":11,"spacingMs":1120,"runners":true,"tanks":true},
        {"count":12,"hp":74,"speed":27.25,"gold":12,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":28.84,"gold":13,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.42,"gold":14,"spacingMs":1060,"runners":true,"tanks":true},
    ] },
    { id:14, name:"Quick Feet", map:8, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":25,"speed":19.48,"gold":8,"spacingMs":1230,"runners":false,"tanks":false},
        {"count":6,"hp":35,"speed":21.07,"gold":9,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":7,"hp":45,"speed":22.65,"gold":9,"spacingMs":1190,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":24.24,"gold":10,"spacingMs":1170,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.82,"gold":11,"spacingMs":1150,"runners":true,"tanks":true},
        {"count":12,"hp":74,"speed":27.4,"gold":12,"spacingMs":1130,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":28.99,"gold":13,"spacingMs":1110,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.57,"gold":14,"spacingMs":1090,"runners":true,"tanks":true},
    ] },
    { id:15, name:"Cannon Yard", map:11, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":23,"speed":19.63,"gold":8,"spacingMs":1225,"runners":false,"tanks":false},
        {"count":6,"hp":33,"speed":21.22,"gold":9,"spacingMs":1205,"runners":false,"tanks":false},
        {"count":7,"hp":43,"speed":22.8,"gold":9,"spacingMs":1185,"runners":false,"tanks":false},
        {"count":8,"hp":52,"speed":24.39,"gold":10,"spacingMs":1165,"runners":true,"tanks":false},
        {"count":11,"hp":62,"speed":25.97,"gold":11,"spacingMs":1145,"runners":true,"tanks":true},
        {"count":12,"hp":72,"speed":27.55,"gold":12,"spacingMs":1125,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":29.14,"gold":13,"spacingMs":1105,"runners":true,"tanks":true},
        {"count":15,"hp":101,"speed":30.72,"gold":14,"spacingMs":1085,"runners":true,"tanks":true},
    ] },
    { id:16, name:"Twin Arrows", map:1, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":23,"speed":19.18,"gold":8,"spacingMs":1220,"runners":false,"tanks":false},
        {"count":6,"hp":33,"speed":20.77,"gold":9,"spacingMs":1200,"runners":false,"tanks":false},
        {"count":7,"hp":43,"speed":22.35,"gold":9,"spacingMs":1180,"runners":true,"tanks":false},
        {"count":8,"hp":53,"speed":23.94,"gold":10,"spacingMs":1160,"runners":true,"tanks":false},
        {"count":11,"hp":63,"speed":25.52,"gold":11,"spacingMs":1140,"runners":true,"tanks":true},
        {"count":12,"hp":73,"speed":27.1,"gold":12,"spacingMs":1120,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.69,"gold":13,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":14,"hp":92,"speed":30.27,"gold":14,"spacingMs":1080,"runners":true,"tanks":true},
    ] },
    { id:17, name:"Frost Bend", map:6, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":24,"speed":19.33,"gold":8,"spacingMs":1215,"runners":false,"tanks":false},
        {"count":6,"hp":34,"speed":20.92,"gold":9,"spacingMs":1195,"runners":false,"tanks":false},
        {"count":7,"hp":44,"speed":22.5,"gold":9,"spacingMs":1175,"runners":true,"tanks":false},
        {"count":8,"hp":53,"speed":24.09,"gold":10,"spacingMs":1155,"runners":true,"tanks":false},
        {"count":11,"hp":63,"speed":25.67,"gold":11,"spacingMs":1135,"runners":true,"tanks":true},
        {"count":12,"hp":73,"speed":27.25,"gold":12,"spacingMs":1115,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.84,"gold":13,"spacingMs":1095,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.42,"gold":14,"spacingMs":1075,"runners":true,"tanks":true},
    ] },
    { id:18, name:"Hill Pass", map:14, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":24,"speed":19.48,"gold":8,"spacingMs":1210,"runners":false,"tanks":false},
        {"count":6,"hp":34,"speed":21.07,"gold":9,"spacingMs":1190,"runners":false,"tanks":false},
        {"count":7,"hp":44,"speed":22.65,"gold":9,"spacingMs":1170,"runners":true,"tanks":false},
        {"count":8,"hp":54,"speed":24.24,"gold":10,"spacingMs":1150,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.82,"gold":11,"spacingMs":1130,"runners":true,"tanks":true},
        {"count":12,"hp":74,"speed":27.4,"gold":12,"spacingMs":1110,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":28.99,"gold":13,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":15,"hp":93,"speed":30.57,"gold":14,"spacingMs":1070,"runners":true,"tanks":true},
    ] },
    { id:19, name:"Warm Up", map:3, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":25,"speed":19.63,"gold":8,"spacingMs":1205,"runners":false,"tanks":false},
        {"count":6,"hp":35,"speed":21.22,"gold":9,"spacingMs":1185,"runners":false,"tanks":false},
        {"count":7,"hp":45,"speed":22.8,"gold":9,"spacingMs":1165,"runners":true,"tanks":false},
        {"count":8,"hp":54,"speed":24.39,"gold":10,"spacingMs":1145,"runners":true,"tanks":false},
        {"count":11,"hp":64,"speed":25.97,"gold":11,"spacingMs":1125,"runners":true,"tanks":true},
        {"count":12,"hp":74,"speed":27.55,"gold":12,"spacingMs":1105,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":29.14,"gold":13,"spacingMs":1085,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.72,"gold":14,"spacingMs":1065,"runners":true,"tanks":true},
    ] },
    { id:20, name:"Night Watch", map:7, startGold:85, lives:14, wavePlan: [
        {"count":5,"hp":23,"speed":19.18,"gold":8,"spacingMs":1200,"runners":false,"tanks":false},
        {"count":6,"hp":33,"speed":20.77,"gold":9,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":7,"hp":43,"speed":22.35,"gold":9,"spacingMs":1160,"runners":true,"tanks":false},
        {"count":8,"hp":52,"speed":23.94,"gold":10,"spacingMs":1140,"runners":true,"tanks":false},
        {"count":11,"hp":62,"speed":25.52,"gold":11,"spacingMs":1120,"runners":true,"tanks":true},
        {"count":13,"hp":78,"speed":27.1,"gold":12,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":14,"hp":88,"speed":28.69,"gold":13,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":15,"hp":98,"speed":30.27,"gold":14,"spacingMs":1060,"runners":true,"tanks":true},
    ] },
    { id:21, name:"Crossroads", map:9, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":26,"speed":20.64,"gold":7,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":7,"hp":37,"speed":22.33,"gold":8,"spacingMs":1160,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":24.03,"gold":8,"spacingMs":1140,"runners":true,"tanks":false},
        {"count":9,"hp":59,"speed":25.72,"gold":9,"spacingMs":1120,"runners":true,"tanks":false},
        {"count":12,"hp":70,"speed":27.41,"gold":11,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":13,"hp":81,"speed":29.1,"gold":12,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.79,"gold":13,"spacingMs":1060,"runners":true,"tanks":true},
        {"count":16,"hp":104,"speed":32.49,"gold":14,"spacingMs":1040,"runners":true,"tanks":true},
    ] },
    { id:22, name:"Saw Mill", map:12, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":27,"speed":20.79,"gold":7,"spacingMs":1175,"runners":false,"tanks":false},
        {"count":7,"hp":38,"speed":22.48,"gold":8,"spacingMs":1155,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":24.18,"gold":8,"spacingMs":1135,"runners":true,"tanks":false},
        {"count":9,"hp":60,"speed":25.87,"gold":9,"spacingMs":1115,"runners":true,"tanks":false},
        {"count":12,"hp":71,"speed":27.56,"gold":11,"spacingMs":1095,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":29.25,"gold":12,"spacingMs":1075,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.94,"gold":13,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":15,"hp":104,"speed":32.64,"gold":14,"spacingMs":1035,"runners":true,"tanks":true},
    ] },
    { id:23, name:"Ridge Line", map:13, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":27,"speed":20.94,"gold":7,"spacingMs":1170,"runners":false,"tanks":false},
        {"count":7,"hp":38,"speed":22.63,"gold":8,"spacingMs":1150,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":24.33,"gold":8,"spacingMs":1130,"runners":true,"tanks":false},
        {"count":9,"hp":60,"speed":26.02,"gold":9,"spacingMs":1110,"runners":true,"tanks":false},
        {"count":12,"hp":71,"speed":27.71,"gold":11,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":29.4,"gold":12,"spacingMs":1070,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":31.09,"gold":13,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":15,"hp":105,"speed":32.79,"gold":14,"spacingMs":1030,"runners":true,"tanks":true},
    ] },
    { id:24, name:"Cold Creek", map:2, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":28,"speed":20.49,"gold":7,"spacingMs":1165,"runners":false,"tanks":false},
        {"count":7,"hp":39,"speed":22.18,"gold":8,"spacingMs":1145,"runners":false,"tanks":false},
        {"count":8,"hp":50,"speed":23.88,"gold":8,"spacingMs":1125,"runners":true,"tanks":false},
        {"count":9,"hp":61,"speed":25.57,"gold":9,"spacingMs":1105,"runners":true,"tanks":false},
        {"count":12,"hp":72,"speed":27.26,"gold":11,"spacingMs":1085,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":28.95,"gold":12,"spacingMs":1065,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.64,"gold":13,"spacingMs":1045,"runners":true,"tanks":true},
        {"count":16,"hp":105,"speed":32.34,"gold":14,"spacingMs":1025,"runners":true,"tanks":true},
    ] },
    { id:25, name:"Heavy Step", map:4, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":26,"speed":20.64,"gold":7,"spacingMs":1160,"runners":false,"tanks":false},
        {"count":7,"hp":37,"speed":22.33,"gold":8,"spacingMs":1140,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":24.03,"gold":8,"spacingMs":1120,"runners":true,"tanks":false},
        {"count":9,"hp":59,"speed":25.72,"gold":9,"spacingMs":1100,"runners":true,"tanks":false},
        {"count":12,"hp":70,"speed":27.41,"gold":11,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":13,"hp":81,"speed":29.1,"gold":12,"spacingMs":1060,"runners":true,"tanks":true},
        {"count":16,"hp":92,"speed":30.79,"gold":13,"spacingMs":1040,"runners":true,"tanks":true},
        {"count":17,"hp":103,"speed":32.49,"gold":14,"spacingMs":1020,"runners":true,"tanks":true},
    ] },
    { id:26, name:"Fork Guard", map:11, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":26,"speed":20.79,"gold":7,"spacingMs":1155,"runners":false,"tanks":false},
        {"count":7,"hp":37,"speed":22.48,"gold":8,"spacingMs":1135,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":24.18,"gold":8,"spacingMs":1115,"runners":true,"tanks":false},
        {"count":9,"hp":59,"speed":25.87,"gold":9,"spacingMs":1095,"runners":true,"tanks":true},
        {"count":12,"hp":70,"speed":27.56,"gold":11,"spacingMs":1075,"runners":true,"tanks":true},
        {"count":13,"hp":81,"speed":29.25,"gold":12,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":30.94,"gold":13,"spacingMs":1035,"runners":true,"tanks":true},
        {"count":15,"hp":104,"speed":32.64,"gold":14,"spacingMs":1015,"runners":true,"tanks":true},
    ] },
    { id:27, name:"Open Fire", map:0, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":27,"speed":20.94,"gold":7,"spacingMs":1150,"runners":false,"tanks":false},
        {"count":7,"hp":38,"speed":22.63,"gold":8,"spacingMs":1130,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":24.33,"gold":8,"spacingMs":1110,"runners":true,"tanks":false},
        {"count":9,"hp":60,"speed":26.02,"gold":9,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":12,"hp":71,"speed":27.71,"gold":11,"spacingMs":1070,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":29.4,"gold":12,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":14,"hp":93,"speed":31.09,"gold":13,"spacingMs":1030,"runners":true,"tanks":true},
        {"count":16,"hp":104,"speed":32.79,"gold":14,"spacingMs":1010,"runners":true,"tanks":true},
    ] },
    { id:28, name:"Double Back", map:6, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":27,"speed":20.49,"gold":7,"spacingMs":1180,"runners":false,"tanks":false},
        {"count":7,"hp":38,"speed":22.18,"gold":8,"spacingMs":1160,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":23.88,"gold":8,"spacingMs":1140,"runners":true,"tanks":false},
        {"count":9,"hp":60,"speed":25.57,"gold":9,"spacingMs":1120,"runners":true,"tanks":true},
        {"count":12,"hp":71,"speed":27.26,"gold":11,"spacingMs":1100,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":28.95,"gold":12,"spacingMs":1080,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.64,"gold":13,"spacingMs":1060,"runners":true,"tanks":true},
        {"count":15,"hp":105,"speed":32.34,"gold":14,"spacingMs":1040,"runners":true,"tanks":true},
    ] },
    { id:29, name:"Iron Mile", map:5, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":28,"speed":20.64,"gold":7,"spacingMs":1175,"runners":false,"tanks":false},
        {"count":7,"hp":39,"speed":22.33,"gold":8,"spacingMs":1155,"runners":false,"tanks":false},
        {"count":8,"hp":50,"speed":24.03,"gold":8,"spacingMs":1135,"runners":true,"tanks":false},
        {"count":9,"hp":61,"speed":25.72,"gold":9,"spacingMs":1115,"runners":true,"tanks":true},
        {"count":12,"hp":72,"speed":27.41,"gold":11,"spacingMs":1095,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":29.1,"gold":12,"spacingMs":1075,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.79,"gold":13,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":15,"hp":105,"speed":32.49,"gold":14,"spacingMs":1035,"runners":true,"tanks":true},
    ] },
    { id:30, name:"Amber Gate", map:15, startGold:80, lives:13, wavePlan: [
        {"count":6,"hp":26,"speed":20.79,"gold":7,"spacingMs":1170,"runners":false,"tanks":false},
        {"count":7,"hp":37,"speed":22.48,"gold":8,"spacingMs":1150,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":24.18,"gold":8,"spacingMs":1130,"runners":true,"tanks":false},
        {"count":9,"hp":59,"speed":25.87,"gold":9,"spacingMs":1110,"runners":true,"tanks":true},
        {"count":12,"hp":70,"speed":27.56,"gold":11,"spacingMs":1090,"runners":true,"tanks":true},
        {"count":14,"hp":87,"speed":29.25,"gold":12,"spacingMs":1070,"runners":true,"tanks":true},
        {"count":15,"hp":98,"speed":30.94,"gold":13,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":17,"hp":109,"speed":32.64,"gold":14,"spacingMs":1030,"runners":true,"tanks":true},
    ] },
    { id:31, name:"Rush Hour", map:8, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":29,"speed":22.25,"gold":7,"spacingMs":1115,"runners":false,"tanks":false},
        {"count":7,"hp":41,"speed":24.05,"gold":8,"spacingMs":1095,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":25.85,"gold":8,"spacingMs":1075,"runners":true,"tanks":false},
        {"count":9,"hp":65,"speed":27.65,"gold":9,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":12,"hp":77,"speed":29.45,"gold":10,"spacingMs":1035,"runners":true,"tanks":true},
        {"count":13,"hp":89,"speed":31.25,"gold":11,"spacingMs":1015,"runners":true,"tanks":true},
        {"count":14,"hp":101,"speed":33.05,"gold":12,"spacingMs":995,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.85,"gold":13,"spacingMs":975,"runners":true,"tanks":true},
    ] },
    { id:32, name:"Tank Trail", map:10, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":29,"speed":21.8,"gold":7,"spacingMs":1110,"runners":false,"tanks":false},
        {"count":7,"hp":41,"speed":23.6,"gold":8,"spacingMs":1090,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":25.4,"gold":8,"spacingMs":1070,"runners":true,"tanks":false},
        {"count":9,"hp":65,"speed":27.2,"gold":9,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":12,"hp":77,"speed":29,"gold":10,"spacingMs":1030,"runners":true,"tanks":true},
        {"count":13,"hp":89,"speed":30.8,"gold":11,"spacingMs":1010,"runners":true,"tanks":true},
        {"count":14,"hp":101,"speed":32.6,"gold":12,"spacingMs":990,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.4,"gold":13,"spacingMs":970,"runners":true,"tanks":true},
    ] },
    { id:33, name:"Narrow Bend", map:1, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":30,"speed":21.95,"gold":7,"spacingMs":1105,"runners":false,"tanks":false},
        {"count":7,"hp":42,"speed":23.75,"gold":8,"spacingMs":1085,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":25.55,"gold":8,"spacingMs":1065,"runners":true,"tanks":false},
        {"count":9,"hp":66,"speed":27.35,"gold":9,"spacingMs":1045,"runners":true,"tanks":true},
        {"count":12,"hp":78,"speed":29.15,"gold":10,"spacingMs":1025,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":30.95,"gold":11,"spacingMs":1005,"runners":true,"tanks":true},
        {"count":14,"hp":102,"speed":32.75,"gold":12,"spacingMs":985,"runners":true,"tanks":true},
        {"count":16,"hp":114,"speed":34.55,"gold":13,"spacingMs":965,"runners":true,"tanks":true},
    ] },
    { id:34, name:"Frostbite", map:3, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":30,"speed":22.1,"gold":7,"spacingMs":1100,"runners":false,"tanks":false},
        {"count":7,"hp":42,"speed":23.9,"gold":8,"spacingMs":1080,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":25.7,"gold":8,"spacingMs":1060,"runners":true,"tanks":false},
        {"count":9,"hp":66,"speed":27.5,"gold":9,"spacingMs":1040,"runners":true,"tanks":true},
        {"count":12,"hp":78,"speed":29.3,"gold":10,"spacingMs":1020,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.1,"gold":11,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":14,"hp":102,"speed":32.9,"gold":12,"spacingMs":980,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.7,"gold":13,"spacingMs":960,"runners":true,"tanks":true},
    ] },
    { id:35, name:"Cannon Row", map:14, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":28,"speed":22.25,"gold":7,"spacingMs":1130,"runners":false,"tanks":false},
        {"count":7,"hp":40,"speed":24.05,"gold":8,"spacingMs":1110,"runners":false,"tanks":false},
        {"count":8,"hp":52,"speed":25.85,"gold":8,"spacingMs":1090,"runners":true,"tanks":false},
        {"count":9,"hp":64,"speed":27.65,"gold":9,"spacingMs":1070,"runners":true,"tanks":true},
        {"count":12,"hp":76,"speed":29.45,"gold":10,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":13,"hp":88,"speed":31.25,"gold":11,"spacingMs":1030,"runners":true,"tanks":true},
        {"count":14,"hp":100,"speed":33.05,"gold":12,"spacingMs":1010,"runners":true,"tanks":true},
        {"count":15,"hp":112,"speed":34.85,"gold":13,"spacingMs":990,"runners":true,"tanks":true},
    ] },
    { id:36, name:"Switch Run", map:7, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":29,"speed":21.8,"gold":7,"spacingMs":1125,"runners":false,"tanks":false},
        {"count":7,"hp":41,"speed":23.6,"gold":8,"spacingMs":1105,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":25.4,"gold":8,"spacingMs":1085,"runners":true,"tanks":false},
        {"count":9,"hp":65,"speed":27.2,"gold":9,"spacingMs":1065,"runners":true,"tanks":true},
        {"count":12,"hp":77,"speed":29,"gold":10,"spacingMs":1045,"runners":true,"tanks":true},
        {"count":13,"hp":89,"speed":30.8,"gold":11,"spacingMs":1025,"runners":true,"tanks":true},
        {"count":14,"hp":101,"speed":32.6,"gold":12,"spacingMs":1005,"runners":true,"tanks":true},
        {"count":16,"hp":113,"speed":34.4,"gold":13,"spacingMs":985,"runners":true,"tanks":true},
    ] },
    { id:37, name:"High Tide", map:12, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":29,"speed":21.95,"gold":7,"spacingMs":1120,"runners":false,"tanks":false},
        {"count":7,"hp":41,"speed":23.75,"gold":8,"spacingMs":1100,"runners":false,"tanks":false},
        {"count":8,"hp":53,"speed":25.55,"gold":8,"spacingMs":1080,"runners":true,"tanks":false},
        {"count":9,"hp":65,"speed":27.35,"gold":9,"spacingMs":1060,"runners":true,"tanks":true},
        {"count":12,"hp":77,"speed":29.15,"gold":10,"spacingMs":1040,"runners":true,"tanks":true},
        {"count":13,"hp":89,"speed":30.95,"gold":11,"spacingMs":1020,"runners":true,"tanks":true},
        {"count":14,"hp":101,"speed":32.75,"gold":12,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.55,"gold":13,"spacingMs":980,"runners":true,"tanks":true},
    ] },
    { id:38, name:"Wolf Pass", map:13, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":30,"speed":22.1,"gold":7,"spacingMs":1115,"runners":false,"tanks":false},
        {"count":7,"hp":42,"speed":23.9,"gold":8,"spacingMs":1095,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":25.7,"gold":8,"spacingMs":1075,"runners":true,"tanks":false},
        {"count":9,"hp":66,"speed":27.5,"gold":9,"spacingMs":1055,"runners":true,"tanks":true},
        {"count":12,"hp":78,"speed":29.3,"gold":10,"spacingMs":1035,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.1,"gold":11,"spacingMs":1015,"runners":true,"tanks":true},
        {"count":14,"hp":102,"speed":32.9,"gold":12,"spacingMs":995,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.7,"gold":13,"spacingMs":975,"runners":true,"tanks":true},
    ] },
    { id:39, name:"Dust Road", map:4, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":30,"speed":22.25,"gold":7,"spacingMs":1110,"runners":false,"tanks":false},
        {"count":7,"hp":42,"speed":24.05,"gold":8,"spacingMs":1090,"runners":false,"tanks":false},
        {"count":8,"hp":54,"speed":25.85,"gold":8,"spacingMs":1070,"runners":true,"tanks":false},
        {"count":9,"hp":66,"speed":27.65,"gold":9,"spacingMs":1050,"runners":true,"tanks":true},
        {"count":12,"hp":78,"speed":29.45,"gold":10,"spacingMs":1030,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.25,"gold":11,"spacingMs":1010,"runners":true,"tanks":true},
        {"count":14,"hp":102,"speed":33.05,"gold":12,"spacingMs":990,"runners":true,"tanks":true},
        {"count":16,"hp":114,"speed":34.85,"gold":13,"spacingMs":970,"runners":true,"tanks":true},
    ] },
    { id:40, name:"Ember Wall", map:9, startGold:75, lives:12, wavePlan: [
        {"count":6,"hp":28,"speed":21.8,"gold":7,"spacingMs":1105,"runners":false,"tanks":false},
        {"count":7,"hp":40,"speed":23.6,"gold":8,"spacingMs":1085,"runners":false,"tanks":false},
        {"count":8,"hp":52,"speed":25.4,"gold":8,"spacingMs":1065,"runners":true,"tanks":false},
        {"count":9,"hp":64,"speed":27.2,"gold":9,"spacingMs":1045,"runners":true,"tanks":true},
        {"count":12,"hp":76,"speed":29,"gold":10,"spacingMs":1025,"runners":true,"tanks":true},
        {"count":14,"hp":94,"speed":30.8,"gold":11,"spacingMs":1005,"runners":true,"tanks":true},
        {"count":15,"hp":106,"speed":32.6,"gold":12,"spacingMs":985,"runners":true,"tanks":true},
        {"count":16,"hp":118,"speed":34.4,"gold":13,"spacingMs":965,"runners":true,"tanks":true},
    ] },
    { id:41, name:"Broken Line", map:11, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":31,"speed":22.82,"gold":7,"spacingMs":1050,"runners":false,"tanks":false},
        {"count":8,"hp":44,"speed":24.69,"gold":8,"spacingMs":1030,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":26.57,"gold":8,"spacingMs":1010,"runners":true,"tanks":false},
        {"count":10,"hp":70,"speed":28.44,"gold":9,"spacingMs":990,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":30.31,"gold":10,"spacingMs":970,"runners":true,"tanks":true},
        {"count":14,"hp":96,"speed":32.18,"gold":11,"spacingMs":950,"runners":true,"tanks":true},
        {"count":15,"hp":109,"speed":34.05,"gold":12,"spacingMs":930,"runners":true,"tanks":true},
        {"count":16,"hp":121,"speed":35.93,"gold":13,"spacingMs":910,"runners":true,"tanks":true},
    ] },
    { id:42, name:"Storm Gate", map:15, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":31,"speed":22.97,"gold":7,"spacingMs":1080,"runners":false,"tanks":false},
        {"count":8,"hp":44,"speed":24.84,"gold":8,"spacingMs":1060,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":26.72,"gold":8,"spacingMs":1040,"runners":true,"tanks":false},
        {"count":10,"hp":70,"speed":28.59,"gold":9,"spacingMs":1020,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":30.46,"gold":10,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":14,"hp":96,"speed":32.33,"gold":11,"spacingMs":980,"runners":true,"tanks":true},
        {"count":15,"hp":109,"speed":34.2,"gold":12,"spacingMs":960,"runners":true,"tanks":true},
        {"count":17,"hp":122,"speed":36.08,"gold":13,"spacingMs":940,"runners":true,"tanks":true},
    ] },
    { id:43, name:"Iron Bend", map:2, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":32,"speed":23.12,"gold":7,"spacingMs":1075,"runners":false,"tanks":false},
        {"count":8,"hp":45,"speed":24.99,"gold":8,"spacingMs":1055,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":26.87,"gold":8,"spacingMs":1035,"runners":true,"tanks":false},
        {"count":10,"hp":71,"speed":28.74,"gold":9,"spacingMs":1015,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":30.61,"gold":10,"spacingMs":995,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.48,"gold":11,"spacingMs":975,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":34.35,"gold":12,"spacingMs":955,"runners":true,"tanks":true},
        {"count":16,"hp":122,"speed":36.23,"gold":13,"spacingMs":935,"runners":true,"tanks":true},
    ] },
    { id:44, name:"Swift Tide", map:6, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":32,"speed":22.67,"gold":7,"spacingMs":1070,"runners":false,"tanks":false},
        {"count":8,"hp":45,"speed":24.54,"gold":8,"spacingMs":1050,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":26.42,"gold":8,"spacingMs":1030,"runners":true,"tanks":false},
        {"count":10,"hp":71,"speed":28.29,"gold":9,"spacingMs":1010,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":30.16,"gold":10,"spacingMs":990,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.03,"gold":11,"spacingMs":970,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":33.9,"gold":12,"spacingMs":950,"runners":true,"tanks":true},
        {"count":16,"hp":123,"speed":35.78,"gold":13,"spacingMs":930,"runners":true,"tanks":true},
    ] },
    { id:45, name:"Cold March", map:0, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":30,"speed":22.82,"gold":7,"spacingMs":1065,"runners":false,"tanks":false},
        {"count":8,"hp":43,"speed":24.69,"gold":8,"spacingMs":1045,"runners":false,"tanks":false},
        {"count":9,"hp":56,"speed":26.57,"gold":8,"spacingMs":1025,"runners":true,"tanks":false},
        {"count":10,"hp":69,"speed":28.44,"gold":9,"spacingMs":1005,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":30.31,"gold":10,"spacingMs":985,"runners":true,"tanks":true},
        {"count":14,"hp":95,"speed":32.18,"gold":11,"spacingMs":965,"runners":true,"tanks":true},
        {"count":15,"hp":108,"speed":34.05,"gold":12,"spacingMs":945,"runners":true,"tanks":true},
        {"count":17,"hp":121,"speed":35.93,"gold":13,"spacingMs":925,"runners":true,"tanks":true},
    ] },
    { id:46, name:"Stone Rain", map:10, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":31,"speed":22.97,"gold":7,"spacingMs":1060,"runners":false,"tanks":false},
        {"count":8,"hp":44,"speed":24.84,"gold":8,"spacingMs":1040,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":26.72,"gold":8,"spacingMs":1020,"runners":true,"tanks":false},
        {"count":10,"hp":70,"speed":28.59,"gold":9,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":30.46,"gold":10,"spacingMs":980,"runners":true,"tanks":true},
        {"count":14,"hp":96,"speed":32.33,"gold":11,"spacingMs":960,"runners":true,"tanks":true},
        {"count":15,"hp":109,"speed":34.2,"gold":12,"spacingMs":940,"runners":true,"tanks":true},
        {"count":16,"hp":121,"speed":36.08,"gold":13,"spacingMs":920,"runners":true,"tanks":true},
    ] },
    { id:47, name:"Twin Siege", map:8, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":31,"speed":23.12,"gold":7,"spacingMs":1055,"runners":false,"tanks":false},
        {"count":8,"hp":44,"speed":24.99,"gold":8,"spacingMs":1035,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":26.87,"gold":8,"spacingMs":1015,"runners":true,"tanks":false},
        {"count":10,"hp":70,"speed":28.74,"gold":9,"spacingMs":995,"runners":true,"tanks":true},
        {"count":13,"hp":83,"speed":30.61,"gold":10,"spacingMs":975,"runners":true,"tanks":true},
        {"count":14,"hp":96,"speed":32.48,"gold":11,"spacingMs":955,"runners":true,"tanks":true},
        {"count":15,"hp":109,"speed":34.35,"gold":12,"spacingMs":935,"runners":true,"tanks":true},
        {"count":16,"hp":122,"speed":36.23,"gold":13,"spacingMs":915,"runners":true,"tanks":true},
    ] },
    { id:48, name:"Dark Mile", map:5, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":32,"speed":22.67,"gold":7,"spacingMs":1050,"runners":false,"tanks":false},
        {"count":8,"hp":45,"speed":24.54,"gold":8,"spacingMs":1030,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":26.42,"gold":8,"spacingMs":1010,"runners":true,"tanks":false},
        {"count":10,"hp":71,"speed":28.29,"gold":9,"spacingMs":990,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":30.16,"gold":10,"spacingMs":970,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.03,"gold":11,"spacingMs":950,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":33.9,"gold":12,"spacingMs":930,"runners":true,"tanks":true},
        {"count":17,"hp":122,"speed":35.78,"gold":13,"spacingMs":910,"runners":true,"tanks":true},
    ] },
    { id:49, name:"Red Ridge", map:13, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":32,"speed":22.82,"gold":7,"spacingMs":1080,"runners":false,"tanks":false},
        {"count":8,"hp":45,"speed":24.69,"gold":8,"spacingMs":1060,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":26.57,"gold":8,"spacingMs":1040,"runners":true,"tanks":false},
        {"count":10,"hp":71,"speed":28.44,"gold":9,"spacingMs":1020,"runners":true,"tanks":true},
        {"count":13,"hp":84,"speed":30.31,"gold":10,"spacingMs":1000,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.18,"gold":11,"spacingMs":980,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":34.05,"gold":12,"spacingMs":960,"runners":true,"tanks":true},
        {"count":16,"hp":123,"speed":35.93,"gold":13,"spacingMs":940,"runners":true,"tanks":true},
    ] },
    { id:50, name:"Last Light", map:7, startGold:72, lives:12, wavePlan: [
        {"count":7,"hp":30,"speed":22.97,"gold":7,"spacingMs":1075,"runners":false,"tanks":false},
        {"count":8,"hp":43,"speed":24.84,"gold":8,"spacingMs":1055,"runners":false,"tanks":false},
        {"count":9,"hp":56,"speed":26.72,"gold":8,"spacingMs":1035,"runners":true,"tanks":false},
        {"count":10,"hp":69,"speed":28.59,"gold":9,"spacingMs":1015,"runners":true,"tanks":true},
        {"count":13,"hp":82,"speed":30.46,"gold":10,"spacingMs":995,"runners":true,"tanks":true},
        {"count":15,"hp":101,"speed":32.33,"gold":11,"spacingMs":975,"runners":true,"tanks":true},
        {"count":16,"hp":114,"speed":34.2,"gold":12,"spacingMs":955,"runners":true,"tanks":true},
        {"count":19,"hp":146,"speed":36.08,"gold":13,"spacingMs":935,"runners":true,"tanks":true},
    ] },
    { id:51, name:"Hammer Run", map:12, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":34,"speed":23.99,"gold":7,"spacingMs":1020,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":25.94,"gold":8,"spacingMs":1000,"runners":false,"tanks":false},
        {"count":9,"hp":62,"speed":27.88,"gold":8,"spacingMs":980,"runners":true,"tanks":false},
        {"count":10,"hp":76,"speed":29.83,"gold":9,"spacingMs":960,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.77,"gold":10,"spacingMs":940,"runners":true,"tanks":true},
        {"count":14,"hp":104,"speed":33.71,"gold":10,"spacingMs":920,"runners":true,"tanks":true},
        {"count":15,"hp":127,"speed":35.66,"gold":11,"spacingMs":900,"runners":true,"tanks":true},
        {"count":17,"hp":141,"speed":37.6,"gold":12,"spacingMs":880,"runners":true,"tanks":true},
    ] },
    { id:52, name:"Frost Lock", map:3, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":34,"speed":23.54,"gold":7,"spacingMs":1015,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":25.49,"gold":8,"spacingMs":995,"runners":false,"tanks":false},
        {"count":9,"hp":62,"speed":27.43,"gold":8,"spacingMs":975,"runners":true,"tanks":false},
        {"count":10,"hp":77,"speed":29.38,"gold":9,"spacingMs":955,"runners":true,"tanks":true},
        {"count":13,"hp":91,"speed":31.32,"gold":10,"spacingMs":935,"runners":true,"tanks":true},
        {"count":14,"hp":105,"speed":33.26,"gold":10,"spacingMs":915,"runners":true,"tanks":true},
        {"count":15,"hp":127,"speed":35.21,"gold":11,"spacingMs":895,"runners":true,"tanks":true},
        {"count":16,"hp":141,"speed":37.15,"gold":12,"spacingMs":875,"runners":true,"tanks":true},
    ] },
    { id:53, name:"Cannon Hill", map:14, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":35,"speed":23.69,"gold":7,"spacingMs":1010,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":25.64,"gold":8,"spacingMs":990,"runners":false,"tanks":false},
        {"count":9,"hp":63,"speed":27.58,"gold":8,"spacingMs":970,"runners":true,"tanks":false},
        {"count":10,"hp":77,"speed":29.53,"gold":9,"spacingMs":950,"runners":true,"tanks":true},
        {"count":13,"hp":91,"speed":31.47,"gold":10,"spacingMs":930,"runners":true,"tanks":true},
        {"count":14,"hp":105,"speed":33.41,"gold":10,"spacingMs":910,"runners":true,"tanks":true},
        {"count":15,"hp":128,"speed":35.36,"gold":11,"spacingMs":890,"runners":true,"tanks":true},
        {"count":16,"hp":142,"speed":37.3,"gold":12,"spacingMs":870,"runners":true,"tanks":true},
    ] },
    { id:54, name:"Grinder", map:9, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":35,"speed":23.84,"gold":7,"spacingMs":1005,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":25.79,"gold":8,"spacingMs":985,"runners":false,"tanks":false},
        {"count":9,"hp":63,"speed":27.73,"gold":8,"spacingMs":965,"runners":true,"tanks":false},
        {"count":10,"hp":78,"speed":29.68,"gold":9,"spacingMs":945,"runners":true,"tanks":true},
        {"count":13,"hp":92,"speed":31.62,"gold":10,"spacingMs":925,"runners":true,"tanks":true},
        {"count":14,"hp":106,"speed":33.56,"gold":10,"spacingMs":905,"runners":true,"tanks":true},
        {"count":15,"hp":128,"speed":35.51,"gold":11,"spacingMs":885,"runners":true,"tanks":true},
        {"count":17,"hp":142,"speed":37.45,"gold":12,"spacingMs":865,"runners":true,"tanks":true},
    ] },
    { id:55, name:"Night Siege", map:15, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":33,"speed":23.99,"gold":7,"spacingMs":1000,"runners":false,"tanks":false},
        {"count":8,"hp":47,"speed":25.94,"gold":8,"spacingMs":980,"runners":false,"tanks":false},
        {"count":9,"hp":61,"speed":27.88,"gold":8,"spacingMs":960,"runners":true,"tanks":false},
        {"count":10,"hp":76,"speed":29.83,"gold":9,"spacingMs":940,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.77,"gold":10,"spacingMs":920,"runners":true,"tanks":true},
        {"count":14,"hp":104,"speed":33.71,"gold":10,"spacingMs":900,"runners":true,"tanks":true},
        {"count":15,"hp":126,"speed":35.66,"gold":11,"spacingMs":880,"runners":true,"tanks":true},
        {"count":16,"hp":140,"speed":37.6,"gold":12,"spacingMs":860,"runners":true,"tanks":true},
    ] },
    { id:56, name:"Long Haul", map:4, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":34,"speed":23.54,"gold":7,"spacingMs":1030,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":25.49,"gold":8,"spacingMs":1010,"runners":false,"tanks":false},
        {"count":9,"hp":62,"speed":27.43,"gold":8,"spacingMs":990,"runners":true,"tanks":false},
        {"count":10,"hp":76,"speed":29.38,"gold":9,"spacingMs":970,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.32,"gold":10,"spacingMs":950,"runners":true,"tanks":true},
        {"count":14,"hp":104,"speed":33.26,"gold":10,"spacingMs":930,"runners":true,"tanks":true},
        {"count":15,"hp":127,"speed":35.21,"gold":11,"spacingMs":910,"runners":true,"tanks":true},
        {"count":16,"hp":141,"speed":37.15,"gold":12,"spacingMs":890,"runners":true,"tanks":true},
    ] },
    { id:57, name:"Bleak Pass", map:1, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":34,"speed":23.69,"gold":7,"spacingMs":1025,"runners":false,"tanks":false},
        {"count":8,"hp":48,"speed":25.64,"gold":8,"spacingMs":1005,"runners":false,"tanks":false},
        {"count":9,"hp":62,"speed":27.58,"gold":8,"spacingMs":985,"runners":true,"tanks":false},
        {"count":10,"hp":77,"speed":29.53,"gold":9,"spacingMs":965,"runners":true,"tanks":true},
        {"count":13,"hp":91,"speed":31.47,"gold":10,"spacingMs":945,"runners":true,"tanks":true},
        {"count":14,"hp":105,"speed":33.41,"gold":10,"spacingMs":925,"runners":true,"tanks":true},
        {"count":15,"hp":127,"speed":35.36,"gold":11,"spacingMs":905,"runners":true,"tanks":true},
        {"count":17,"hp":141,"speed":37.3,"gold":12,"spacingMs":885,"runners":true,"tanks":true},
    ] },
    { id:58, name:"Ash Road", map:11, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":35,"speed":23.84,"gold":7,"spacingMs":1020,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":25.79,"gold":8,"spacingMs":1000,"runners":false,"tanks":false},
        {"count":9,"hp":63,"speed":27.73,"gold":8,"spacingMs":980,"runners":true,"tanks":false},
        {"count":10,"hp":77,"speed":29.68,"gold":9,"spacingMs":960,"runners":true,"tanks":true},
        {"count":13,"hp":91,"speed":31.62,"gold":10,"spacingMs":940,"runners":true,"tanks":true},
        {"count":14,"hp":105,"speed":33.56,"gold":10,"spacingMs":920,"runners":true,"tanks":true},
        {"count":15,"hp":128,"speed":35.51,"gold":11,"spacingMs":900,"runners":true,"tanks":true},
        {"count":16,"hp":142,"speed":37.45,"gold":12,"spacingMs":880,"runners":true,"tanks":true},
    ] },
    { id:59, name:"War Drum", map:6, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":35,"speed":23.99,"gold":7,"spacingMs":1015,"runners":false,"tanks":false},
        {"count":8,"hp":49,"speed":25.94,"gold":8,"spacingMs":995,"runners":false,"tanks":false},
        {"count":9,"hp":63,"speed":27.88,"gold":8,"spacingMs":975,"runners":true,"tanks":false},
        {"count":10,"hp":78,"speed":29.83,"gold":9,"spacingMs":955,"runners":true,"tanks":true},
        {"count":13,"hp":92,"speed":31.77,"gold":10,"spacingMs":935,"runners":true,"tanks":true},
        {"count":14,"hp":106,"speed":33.71,"gold":10,"spacingMs":915,"runners":true,"tanks":true},
        {"count":15,"hp":128,"speed":35.66,"gold":11,"spacingMs":895,"runners":true,"tanks":true},
        {"count":16,"hp":142,"speed":37.6,"gold":12,"spacingMs":875,"runners":true,"tanks":true},
    ] },
    { id:60, name:"Iron Tide", map:2, startGold:68, lives:11, wavePlan: [
        {"count":7,"hp":33,"speed":23.54,"gold":7,"spacingMs":1010,"runners":false,"tanks":false},
        {"count":8,"hp":47,"speed":25.49,"gold":8,"spacingMs":990,"runners":false,"tanks":false},
        {"count":9,"hp":61,"speed":27.43,"gold":8,"spacingMs":970,"runners":true,"tanks":false},
        {"count":10,"hp":76,"speed":29.38,"gold":9,"spacingMs":950,"runners":true,"tanks":true},
        {"count":13,"hp":90,"speed":31.32,"gold":10,"spacingMs":930,"runners":true,"tanks":true},
        {"count":15,"hp":110,"speed":33.26,"gold":10,"spacingMs":910,"runners":true,"tanks":true},
        {"count":16,"hp":132,"speed":35.21,"gold":11,"spacingMs":890,"runners":true,"tanks":true},
        {"count":18,"hp":146,"speed":37.15,"gold":12,"spacingMs":870,"runners":true,"tanks":true},
    ] },
    { id:61, name:"Blood Bend", map:13, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":36,"speed":24.57,"gold":7,"spacingMs":955,"runners":false,"tanks":false},
        {"count":9,"hp":52,"speed":26.58,"gold":8,"spacingMs":935,"runners":false,"tanks":false},
        {"count":10,"hp":67,"speed":28.6,"gold":7,"spacingMs":915,"runners":true,"tanks":false},
        {"count":11,"hp":82,"speed":30.61,"gold":8,"spacingMs":895,"runners":true,"tanks":true},
        {"count":14,"hp":98,"speed":32.63,"gold":9,"spacingMs":875,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.65,"gold":10,"spacingMs":855,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.86,"gold":11,"spacingMs":835,"runners":true,"tanks":true},
        {"count":17,"hp":152,"speed":39.88,"gold":12,"spacingMs":815,"runners":true,"tanks":true},
    ] },
    { id:62, name:"Gauntlet", map:7, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":37,"speed":24.72,"gold":7,"spacingMs":950,"runners":false,"tanks":false},
        {"count":9,"hp":52,"speed":26.73,"gold":8,"spacingMs":930,"runners":false,"tanks":false},
        {"count":10,"hp":68,"speed":28.75,"gold":7,"spacingMs":910,"runners":true,"tanks":false},
        {"count":11,"hp":83,"speed":30.76,"gold":8,"spacingMs":890,"runners":true,"tanks":true},
        {"count":14,"hp":98,"speed":32.78,"gold":9,"spacingMs":870,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.8,"gold":10,"spacingMs":850,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":38.01,"gold":11,"spacingMs":830,"runners":true,"tanks":true},
        {"count":17,"hp":152,"speed":40.03,"gold":12,"spacingMs":810,"runners":true,"tanks":true},
    ] },
    { id:63, name:"Cold Fury", map:8, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":37,"speed":24.87,"gold":7,"spacingMs":980,"runners":false,"tanks":false},
        {"count":9,"hp":53,"speed":26.88,"gold":8,"spacingMs":960,"runners":false,"tanks":false},
        {"count":10,"hp":68,"speed":28.9,"gold":7,"spacingMs":940,"runners":true,"tanks":false},
        {"count":11,"hp":83,"speed":30.91,"gold":8,"spacingMs":920,"runners":true,"tanks":true},
        {"count":14,"hp":99,"speed":32.93,"gold":9,"spacingMs":900,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.95,"gold":10,"spacingMs":880,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":38.16,"gold":11,"spacingMs":860,"runners":true,"tanks":true},
        {"count":18,"hp":153,"speed":40.18,"gold":12,"spacingMs":840,"runners":true,"tanks":true},
    ] },
    { id:64, name:"Siege Line", map:10, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":38,"speed":24.42,"gold":7,"spacingMs":975,"runners":false,"tanks":false},
        {"count":9,"hp":53,"speed":26.43,"gold":8,"spacingMs":955,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":28.45,"gold":7,"spacingMs":935,"runners":true,"tanks":false},
        {"count":11,"hp":84,"speed":30.46,"gold":8,"spacingMs":915,"runners":true,"tanks":true},
        {"count":14,"hp":99,"speed":32.48,"gold":9,"spacingMs":895,"runners":true,"tanks":true},
        {"count":15,"hp":115,"speed":34.5,"gold":10,"spacingMs":875,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.71,"gold":11,"spacingMs":855,"runners":true,"tanks":true},
        {"count":17,"hp":153,"speed":39.73,"gold":12,"spacingMs":835,"runners":true,"tanks":true},
    ] },
    { id:65, name:"Storm Run", map:5, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":36,"speed":24.57,"gold":7,"spacingMs":970,"runners":false,"tanks":false},
        {"count":9,"hp":51,"speed":26.58,"gold":8,"spacingMs":950,"runners":false,"tanks":false},
        {"count":10,"hp":67,"speed":28.6,"gold":7,"spacingMs":930,"runners":true,"tanks":false},
        {"count":11,"hp":82,"speed":30.61,"gold":8,"spacingMs":910,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.63,"gold":9,"spacingMs":890,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.65,"gold":10,"spacingMs":870,"runners":true,"tanks":true},
        {"count":16,"hp":136,"speed":37.86,"gold":11,"spacingMs":850,"runners":true,"tanks":true},
        {"count":17,"hp":151,"speed":39.88,"gold":12,"spacingMs":830,"runners":true,"tanks":true},
    ] },
    { id:66, name:"Bone Yard", map:12, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":36,"speed":24.72,"gold":7,"spacingMs":965,"runners":false,"tanks":false},
        {"count":9,"hp":52,"speed":26.73,"gold":8,"spacingMs":945,"runners":false,"tanks":false},
        {"count":10,"hp":67,"speed":28.75,"gold":7,"spacingMs":925,"runners":true,"tanks":false},
        {"count":11,"hp":82,"speed":30.76,"gold":8,"spacingMs":905,"runners":true,"tanks":true},
        {"count":14,"hp":98,"speed":32.78,"gold":9,"spacingMs":885,"runners":true,"tanks":true},
        {"count":15,"hp":113,"speed":34.8,"gold":10,"spacingMs":865,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":38.01,"gold":11,"spacingMs":845,"runners":true,"tanks":true},
        {"count":18,"hp":152,"speed":40.03,"gold":12,"spacingMs":825,"runners":true,"tanks":true},
    ] },
    { id:67, name:"Black Gate", map:15, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":37,"speed":24.87,"gold":7,"spacingMs":960,"runners":false,"tanks":false},
        {"count":9,"hp":52,"speed":26.88,"gold":8,"spacingMs":940,"runners":false,"tanks":false},
        {"count":10,"hp":68,"speed":28.9,"gold":7,"spacingMs":920,"runners":true,"tanks":false},
        {"count":11,"hp":83,"speed":30.91,"gold":8,"spacingMs":900,"runners":true,"tanks":true},
        {"count":14,"hp":98,"speed":32.93,"gold":9,"spacingMs":880,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.95,"gold":10,"spacingMs":860,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":38.16,"gold":11,"spacingMs":840,"runners":true,"tanks":true},
        {"count":17,"hp":152,"speed":40.18,"gold":12,"spacingMs":820,"runners":true,"tanks":true},
    ] },
    { id:68, name:"Fire Mile", map:0, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":37,"speed":24.42,"gold":7,"spacingMs":955,"runners":false,"tanks":false},
        {"count":9,"hp":53,"speed":26.43,"gold":8,"spacingMs":935,"runners":false,"tanks":false},
        {"count":10,"hp":68,"speed":28.45,"gold":7,"spacingMs":915,"runners":true,"tanks":false},
        {"count":11,"hp":83,"speed":30.46,"gold":8,"spacingMs":895,"runners":true,"tanks":true},
        {"count":14,"hp":99,"speed":32.48,"gold":9,"spacingMs":875,"runners":true,"tanks":true},
        {"count":15,"hp":114,"speed":34.5,"gold":10,"spacingMs":855,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.71,"gold":11,"spacingMs":835,"runners":true,"tanks":true},
        {"count":17,"hp":153,"speed":39.73,"gold":12,"spacingMs":815,"runners":true,"tanks":true},
    ] },
    { id:69, name:"Dead March", map:4, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":38,"speed":24.57,"gold":7,"spacingMs":950,"runners":false,"tanks":false},
        {"count":9,"hp":53,"speed":26.58,"gold":8,"spacingMs":930,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":28.6,"gold":7,"spacingMs":910,"runners":true,"tanks":false},
        {"count":11,"hp":84,"speed":30.61,"gold":8,"spacingMs":890,"runners":true,"tanks":true},
        {"count":14,"hp":99,"speed":32.63,"gold":9,"spacingMs":870,"runners":true,"tanks":true},
        {"count":15,"hp":115,"speed":34.65,"gold":10,"spacingMs":850,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.86,"gold":11,"spacingMs":830,"runners":true,"tanks":true},
        {"count":18,"hp":153,"speed":39.88,"gold":12,"spacingMs":810,"runners":true,"tanks":true},
    ] },
    { id:70, name:"Iron Storm", map:9, startGold:65, lives:11, wavePlan: [
        {"count":8,"hp":36,"speed":24.72,"gold":7,"spacingMs":980,"runners":false,"tanks":false},
        {"count":9,"hp":51,"speed":26.73,"gold":8,"spacingMs":960,"runners":false,"tanks":false},
        {"count":10,"hp":67,"speed":28.75,"gold":7,"spacingMs":940,"runners":true,"tanks":false},
        {"count":11,"hp":82,"speed":30.76,"gold":8,"spacingMs":920,"runners":true,"tanks":true},
        {"count":14,"hp":97,"speed":32.78,"gold":9,"spacingMs":900,"runners":true,"tanks":true},
        {"count":16,"hp":119,"speed":34.8,"gold":10,"spacingMs":880,"runners":true,"tanks":true},
        {"count":17,"hp":142,"speed":38.01,"gold":11,"spacingMs":860,"runners":true,"tanks":true},
        {"count":18,"hp":157,"speed":40.03,"gold":12,"spacingMs":840,"runners":true,"tanks":true},
    ] },
    { id:71, name:"No Mercy", map:11, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":40,"speed":25.74,"gold":6,"spacingMs":925,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":27.83,"gold":7,"spacingMs":905,"runners":false,"tanks":false},
        {"count":10,"hp":73,"speed":29.91,"gold":7,"spacingMs":885,"runners":true,"tanks":false},
        {"count":11,"hp":90,"speed":32,"gold":8,"spacingMs":865,"runners":true,"tanks":true},
        {"count":14,"hp":107,"speed":34.09,"gold":9,"spacingMs":845,"runners":true,"tanks":true},
        {"count":15,"hp":124,"speed":36.18,"gold":10,"spacingMs":825,"runners":true,"tanks":true},
        {"count":16,"hp":149,"speed":39.47,"gold":11,"spacingMs":805,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":41.55,"gold":12,"spacingMs":785,"runners":true,"tanks":true},
    ] },
    { id:72, name:"Deep Frost", map:3, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":40,"speed":25.29,"gold":6,"spacingMs":920,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":27.38,"gold":7,"spacingMs":900,"runners":false,"tanks":false},
        {"count":10,"hp":74,"speed":29.46,"gold":7,"spacingMs":880,"runners":true,"tanks":false},
        {"count":11,"hp":91,"speed":31.55,"gold":8,"spacingMs":860,"runners":true,"tanks":true},
        {"count":14,"hp":107,"speed":33.64,"gold":9,"spacingMs":840,"runners":true,"tanks":true},
        {"count":15,"hp":124,"speed":35.73,"gold":10,"spacingMs":820,"runners":true,"tanks":true},
        {"count":16,"hp":149,"speed":39.02,"gold":11,"spacingMs":800,"runners":true,"tanks":true},
        {"count":18,"hp":166,"speed":41.1,"gold":12,"spacingMs":780,"runners":true,"tanks":true},
    ] },
    { id:73, name:"Cannon Hell", map:14, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":41,"speed":25.44,"gold":6,"spacingMs":915,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":27.53,"gold":7,"spacingMs":895,"runners":false,"tanks":false},
        {"count":10,"hp":74,"speed":29.61,"gold":7,"spacingMs":875,"runners":true,"tanks":false},
        {"count":11,"hp":91,"speed":31.7,"gold":8,"spacingMs":855,"runners":true,"tanks":true},
        {"count":14,"hp":108,"speed":33.79,"gold":9,"spacingMs":835,"runners":true,"tanks":true},
        {"count":15,"hp":125,"speed":35.88,"gold":10,"spacingMs":815,"runners":true,"tanks":true},
        {"count":16,"hp":150,"speed":39.17,"gold":11,"spacingMs":795,"runners":true,"tanks":true},
        {"count":17,"hp":166,"speed":41.25,"gold":12,"spacingMs":775,"runners":true,"tanks":true},
    ] },
    { id:74, name:"Titan Walk", map:6, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":41,"speed":25.59,"gold":6,"spacingMs":910,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":27.68,"gold":7,"spacingMs":890,"runners":false,"tanks":false},
        {"count":10,"hp":75,"speed":29.76,"gold":7,"spacingMs":870,"runners":true,"tanks":false},
        {"count":11,"hp":92,"speed":31.85,"gold":8,"spacingMs":850,"runners":true,"tanks":true},
        {"count":14,"hp":108,"speed":33.94,"gold":9,"spacingMs":830,"runners":true,"tanks":true},
        {"count":15,"hp":125,"speed":36.03,"gold":10,"spacingMs":810,"runners":true,"tanks":true},
        {"count":16,"hp":150,"speed":39.32,"gold":11,"spacingMs":790,"runners":true,"tanks":true},
        {"count":17,"hp":167,"speed":41.4,"gold":12,"spacingMs":770,"runners":true,"tanks":true},
    ] },
    { id:75, name:"Razor Path", map:1, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":39,"speed":25.74,"gold":6,"spacingMs":905,"runners":false,"tanks":false},
        {"count":9,"hp":56,"speed":27.83,"gold":7,"spacingMs":885,"runners":false,"tanks":false},
        {"count":10,"hp":73,"speed":29.91,"gold":7,"spacingMs":865,"runners":true,"tanks":false},
        {"count":11,"hp":90,"speed":32,"gold":8,"spacingMs":845,"runners":true,"tanks":true},
        {"count":14,"hp":106,"speed":34.09,"gold":9,"spacingMs":825,"runners":true,"tanks":true},
        {"count":15,"hp":123,"speed":36.18,"gold":10,"spacingMs":805,"runners":true,"tanks":true},
        {"count":16,"hp":148,"speed":39.47,"gold":11,"spacingMs":785,"runners":true,"tanks":true},
        {"count":18,"hp":190,"speed":43.05,"gold":12,"spacingMs":765,"runners":true,"tanks":true},
    ] },
    { id:76, name:"Grim Tide", map:2, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":40,"speed":25.29,"gold":6,"spacingMs":900,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":27.38,"gold":7,"spacingMs":880,"runners":false,"tanks":false},
        {"count":10,"hp":73,"speed":29.46,"gold":7,"spacingMs":860,"runners":true,"tanks":false},
        {"count":11,"hp":90,"speed":31.55,"gold":8,"spacingMs":840,"runners":true,"tanks":true},
        {"count":14,"hp":107,"speed":33.64,"gold":9,"spacingMs":820,"runners":true,"tanks":true},
        {"count":15,"hp":124,"speed":35.73,"gold":10,"spacingMs":800,"runners":true,"tanks":true},
        {"count":16,"hp":149,"speed":39.02,"gold":11,"spacingMs":780,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":41.1,"gold":12,"spacingMs":760,"runners":true,"tanks":true},
    ] },
    { id:77, name:"Last Stand", map:7, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":40,"speed":25.44,"gold":6,"spacingMs":930,"runners":false,"tanks":false},
        {"count":9,"hp":57,"speed":27.53,"gold":7,"spacingMs":910,"runners":false,"tanks":false},
        {"count":10,"hp":74,"speed":29.61,"gold":7,"spacingMs":890,"runners":true,"tanks":false},
        {"count":11,"hp":91,"speed":31.7,"gold":8,"spacingMs":870,"runners":true,"tanks":true},
        {"count":14,"hp":107,"speed":33.79,"gold":9,"spacingMs":850,"runners":true,"tanks":true},
        {"count":15,"hp":124,"speed":35.88,"gold":10,"spacingMs":830,"runners":true,"tanks":true},
        {"count":16,"hp":149,"speed":39.17,"gold":11,"spacingMs":810,"runners":true,"tanks":true},
        {"count":17,"hp":166,"speed":41.25,"gold":12,"spacingMs":790,"runners":true,"tanks":true},
    ] },
    { id:78, name:"Wolf Siege", map:13, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":41,"speed":25.59,"gold":6,"spacingMs":925,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":27.68,"gold":7,"spacingMs":905,"runners":false,"tanks":false},
        {"count":10,"hp":74,"speed":29.76,"gold":7,"spacingMs":885,"runners":true,"tanks":false},
        {"count":11,"hp":91,"speed":31.85,"gold":8,"spacingMs":865,"runners":true,"tanks":true},
        {"count":14,"hp":108,"speed":33.94,"gold":9,"spacingMs":845,"runners":true,"tanks":true},
        {"count":15,"hp":125,"speed":36.03,"gold":10,"spacingMs":825,"runners":true,"tanks":true},
        {"count":16,"hp":150,"speed":39.32,"gold":11,"spacingMs":805,"runners":true,"tanks":true},
        {"count":18,"hp":166,"speed":41.4,"gold":12,"spacingMs":785,"runners":true,"tanks":true},
    ] },
    { id:79, name:"Ash Storm", map:10, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":41,"speed":25.74,"gold":6,"spacingMs":920,"runners":false,"tanks":false},
        {"count":9,"hp":58,"speed":27.83,"gold":7,"spacingMs":900,"runners":false,"tanks":false},
        {"count":10,"hp":75,"speed":29.91,"gold":7,"spacingMs":880,"runners":true,"tanks":false},
        {"count":11,"hp":92,"speed":32,"gold":8,"spacingMs":860,"runners":true,"tanks":true},
        {"count":14,"hp":108,"speed":34.09,"gold":9,"spacingMs":840,"runners":true,"tanks":true},
        {"count":15,"hp":125,"speed":36.18,"gold":10,"spacingMs":820,"runners":true,"tanks":true},
        {"count":16,"hp":150,"speed":39.47,"gold":11,"spacingMs":800,"runners":true,"tanks":true},
        {"count":17,"hp":167,"speed":41.55,"gold":12,"spacingMs":780,"runners":true,"tanks":true},
    ] },
    { id:80, name:"Break Point", map:15, startGold:62, lives:10, wavePlan: [
        {"count":8,"hp":39,"speed":25.29,"gold":6,"spacingMs":915,"runners":false,"tanks":false},
        {"count":9,"hp":56,"speed":27.38,"gold":7,"spacingMs":895,"runners":false,"tanks":false},
        {"count":10,"hp":73,"speed":29.46,"gold":7,"spacingMs":875,"runners":true,"tanks":false},
        {"count":11,"hp":90,"speed":31.55,"gold":8,"spacingMs":855,"runners":true,"tanks":true},
        {"count":14,"hp":106,"speed":33.64,"gold":9,"spacingMs":835,"runners":true,"tanks":true},
        {"count":16,"hp":129,"speed":35.73,"gold":10,"spacingMs":815,"runners":true,"tanks":true},
        {"count":17,"hp":154,"speed":39.02,"gold":11,"spacingMs":795,"runners":true,"tanks":true},
        {"count":18,"hp":171,"speed":41.1,"gold":12,"spacingMs":775,"runners":true,"tanks":true},
    ] },
    { id:81, name:"Overrun", map:12, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":44,"speed":26.31,"gold":6,"spacingMs":820,"runners":false,"tanks":false},
        {"count":10,"hp":63,"speed":28.47,"gold":7,"spacingMs":800,"runners":false,"tanks":false},
        {"count":11,"hp":81,"speed":30.63,"gold":7,"spacingMs":780,"runners":true,"tanks":false},
        {"count":12,"hp":100,"speed":32.79,"gold":8,"spacingMs":760,"runners":true,"tanks":true},
        {"count":15,"hp":118,"speed":34.95,"gold":9,"spacingMs":740,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.11,"gold":10,"spacingMs":720,"runners":true,"tanks":true},
        {"count":17,"hp":164,"speed":40.47,"gold":11,"spacingMs":700,"runners":true,"tanks":true},
        {"count":19,"hp":182,"speed":42.63,"gold":11,"spacingMs":680,"runners":true,"tanks":true},
    ] },
    { id:82, name:"Red Alert", map:4, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":44,"speed":26.46,"gold":6,"spacingMs":815,"runners":false,"tanks":false},
        {"count":10,"hp":63,"speed":28.62,"gold":7,"spacingMs":795,"runners":false,"tanks":false},
        {"count":11,"hp":82,"speed":30.78,"gold":7,"spacingMs":775,"runners":true,"tanks":false},
        {"count":12,"hp":100,"speed":32.94,"gold":8,"spacingMs":755,"runners":true,"tanks":true},
        {"count":15,"hp":119,"speed":35.1,"gold":9,"spacingMs":735,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.26,"gold":10,"spacingMs":715,"runners":true,"tanks":true},
        {"count":17,"hp":164,"speed":40.62,"gold":11,"spacingMs":695,"runners":true,"tanks":true},
        {"count":18,"hp":183,"speed":42.78,"gold":11,"spacingMs":675,"runners":true,"tanks":true},
    ] },
    { id:83, name:"Ice Wall", map:8, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":45,"speed":26.61,"gold":6,"spacingMs":810,"runners":false,"tanks":false},
        {"count":10,"hp":64,"speed":28.77,"gold":7,"spacingMs":790,"runners":false,"tanks":false},
        {"count":11,"hp":82,"speed":30.93,"gold":7,"spacingMs":770,"runners":true,"tanks":false},
        {"count":12,"hp":101,"speed":33.09,"gold":8,"spacingMs":750,"runners":true,"tanks":true},
        {"count":15,"hp":119,"speed":35.25,"gold":9,"spacingMs":730,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.41,"gold":10,"spacingMs":710,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":40.77,"gold":11,"spacingMs":690,"runners":true,"tanks":true},
        {"count":18,"hp":183,"speed":42.93,"gold":11,"spacingMs":670,"runners":true,"tanks":true},
    ] },
    { id:84, name:"Thunder Run", map:5, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":45,"speed":26.16,"gold":6,"spacingMs":840,"runners":false,"tanks":false},
        {"count":10,"hp":64,"speed":28.32,"gold":7,"spacingMs":820,"runners":false,"tanks":false},
        {"count":11,"hp":83,"speed":30.48,"gold":7,"spacingMs":800,"runners":true,"tanks":false},
        {"count":12,"hp":101,"speed":32.64,"gold":8,"spacingMs":780,"runners":true,"tanks":true},
        {"count":15,"hp":120,"speed":34.8,"gold":9,"spacingMs":760,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":36.96,"gold":10,"spacingMs":740,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":40.32,"gold":11,"spacingMs":720,"runners":true,"tanks":true},
        {"count":19,"hp":184,"speed":42.48,"gold":11,"spacingMs":700,"runners":true,"tanks":true},
    ] },
    { id:85, name:"Death Row", map:9, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":43,"speed":26.31,"gold":6,"spacingMs":835,"runners":false,"tanks":false},
        {"count":10,"hp":62,"speed":28.47,"gold":7,"spacingMs":815,"runners":false,"tanks":false},
        {"count":11,"hp":81,"speed":30.63,"gold":7,"spacingMs":795,"runners":true,"tanks":false},
        {"count":12,"hp":99,"speed":32.79,"gold":8,"spacingMs":775,"runners":true,"tanks":true},
        {"count":15,"hp":118,"speed":34.95,"gold":9,"spacingMs":755,"runners":true,"tanks":true},
        {"count":16,"hp":136,"speed":37.11,"gold":10,"spacingMs":735,"runners":true,"tanks":true},
        {"count":17,"hp":163,"speed":40.47,"gold":11,"spacingMs":715,"runners":true,"tanks":true},
        {"count":18,"hp":182,"speed":42.63,"gold":11,"spacingMs":695,"runners":true,"tanks":true},
    ] },
    { id:86, name:"Final Bend", map:0, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":44,"speed":26.46,"gold":6,"spacingMs":830,"runners":false,"tanks":false},
        {"count":10,"hp":63,"speed":28.62,"gold":7,"spacingMs":810,"runners":false,"tanks":false},
        {"count":11,"hp":81,"speed":30.78,"gold":7,"spacingMs":790,"runners":true,"tanks":false},
        {"count":12,"hp":100,"speed":32.94,"gold":8,"spacingMs":770,"runners":true,"tanks":true},
        {"count":15,"hp":118,"speed":35.1,"gold":9,"spacingMs":750,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.26,"gold":10,"spacingMs":730,"runners":true,"tanks":true},
        {"count":17,"hp":164,"speed":40.62,"gold":11,"spacingMs":710,"runners":true,"tanks":true},
        {"count":18,"hp":182,"speed":42.78,"gold":11,"spacingMs":690,"runners":true,"tanks":true},
    ] },
    { id:87, name:"Crimson Mile", map:11, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":44,"speed":26.61,"gold":6,"spacingMs":825,"runners":false,"tanks":false},
        {"count":10,"hp":63,"speed":28.77,"gold":7,"spacingMs":805,"runners":false,"tanks":false},
        {"count":11,"hp":82,"speed":30.93,"gold":7,"spacingMs":785,"runners":true,"tanks":false},
        {"count":12,"hp":100,"speed":33.09,"gold":8,"spacingMs":765,"runners":true,"tanks":true},
        {"count":15,"hp":119,"speed":35.25,"gold":9,"spacingMs":745,"runners":true,"tanks":true},
        {"count":16,"hp":137,"speed":37.41,"gold":10,"spacingMs":725,"runners":true,"tanks":true},
        {"count":17,"hp":164,"speed":40.77,"gold":11,"spacingMs":705,"runners":true,"tanks":true},
        {"count":19,"hp":183,"speed":42.93,"gold":11,"spacingMs":685,"runners":true,"tanks":true},
    ] },
    { id:88, name:"Iron Fist", map:14, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":45,"speed":26.16,"gold":6,"spacingMs":820,"runners":false,"tanks":false},
        {"count":10,"hp":64,"speed":28.32,"gold":7,"spacingMs":800,"runners":false,"tanks":false},
        {"count":11,"hp":82,"speed":30.48,"gold":7,"spacingMs":780,"runners":true,"tanks":false},
        {"count":12,"hp":101,"speed":32.64,"gold":8,"spacingMs":760,"runners":true,"tanks":true},
        {"count":15,"hp":119,"speed":34.8,"gold":9,"spacingMs":740,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":36.96,"gold":10,"spacingMs":720,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":40.32,"gold":11,"spacingMs":700,"runners":true,"tanks":true},
        {"count":18,"hp":183,"speed":42.48,"gold":11,"spacingMs":680,"runners":true,"tanks":true},
    ] },
    { id:89, name:"Dark Tide", map:6, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":45,"speed":26.31,"gold":6,"spacingMs":815,"runners":false,"tanks":false},
        {"count":10,"hp":64,"speed":28.47,"gold":7,"spacingMs":795,"runners":false,"tanks":false},
        {"count":11,"hp":83,"speed":30.63,"gold":7,"spacingMs":775,"runners":true,"tanks":false},
        {"count":12,"hp":101,"speed":32.79,"gold":8,"spacingMs":755,"runners":true,"tanks":true},
        {"count":15,"hp":120,"speed":34.95,"gold":9,"spacingMs":735,"runners":true,"tanks":true},
        {"count":16,"hp":138,"speed":37.11,"gold":10,"spacingMs":715,"runners":true,"tanks":true},
        {"count":17,"hp":165,"speed":40.47,"gold":11,"spacingMs":695,"runners":true,"tanks":true},
        {"count":18,"hp":184,"speed":42.63,"gold":11,"spacingMs":675,"runners":true,"tanks":true},
    ] },
    { id:90, name:"Hell Gate", map:13, startGold:58, lives:10, wavePlan: [
        {"count":9,"hp":43,"speed":26.46,"gold":6,"spacingMs":810,"runners":false,"tanks":false},
        {"count":10,"hp":62,"speed":28.62,"gold":7,"spacingMs":790,"runners":false,"tanks":false},
        {"count":11,"hp":81,"speed":30.78,"gold":7,"spacingMs":770,"runners":true,"tanks":false},
        {"count":12,"hp":99,"speed":32.94,"gold":8,"spacingMs":750,"runners":true,"tanks":true},
        {"count":15,"hp":118,"speed":35.1,"gold":9,"spacingMs":730,"runners":true,"tanks":true},
        {"count":17,"hp":142,"speed":37.26,"gold":10,"spacingMs":710,"runners":true,"tanks":true},
        {"count":18,"hp":169,"speed":40.62,"gold":11,"spacingMs":690,"runners":true,"tanks":true},
        {"count":20,"hp":188,"speed":42.78,"gold":11,"spacingMs":670,"runners":true,"tanks":true},
    ] },
    { id:91, name:"Master I", map:15, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":49,"speed":27.7,"gold":6,"spacingMs":790,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":29.95,"gold":7,"spacingMs":770,"runners":false,"tanks":false},
        {"count":11,"hp":90,"speed":32.2,"gold":7,"spacingMs":750,"runners":true,"tanks":false},
        {"count":12,"hp":111,"speed":34.45,"gold":8,"spacingMs":730,"runners":true,"tanks":true},
        {"count":15,"hp":131,"speed":36.7,"gold":9,"spacingMs":710,"runners":true,"tanks":true},
        {"count":16,"hp":152,"speed":38.95,"gold":9,"spacingMs":690,"runners":true,"tanks":true},
        {"count":17,"hp":181,"speed":42.4,"gold":10,"spacingMs":670,"runners":true,"tanks":true},
        {"count":18,"hp":201,"speed":44.65,"gold":11,"spacingMs":650,"runners":true,"tanks":true},
    ] },
    { id:92, name:"Master II", map:7, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":49,"speed":27.25,"gold":6,"spacingMs":785,"runners":false,"tanks":false},
        {"count":10,"hp":70,"speed":29.5,"gold":7,"spacingMs":765,"runners":false,"tanks":false},
        {"count":11,"hp":90,"speed":31.75,"gold":7,"spacingMs":745,"runners":true,"tanks":false},
        {"count":12,"hp":111,"speed":34,"gold":8,"spacingMs":725,"runners":true,"tanks":true},
        {"count":15,"hp":132,"speed":36.25,"gold":9,"spacingMs":705,"runners":true,"tanks":true},
        {"count":16,"hp":152,"speed":38.5,"gold":9,"spacingMs":685,"runners":true,"tanks":true},
        {"count":17,"hp":181,"speed":41.95,"gold":10,"spacingMs":665,"runners":true,"tanks":true},
        {"count":18,"hp":202,"speed":44.2,"gold":11,"spacingMs":645,"runners":true,"tanks":true},
    ] },
    { id:93, name:"Master III", map:10, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":50,"speed":27.4,"gold":6,"spacingMs":780,"runners":false,"tanks":false},
        {"count":10,"hp":70,"speed":29.65,"gold":7,"spacingMs":760,"runners":false,"tanks":false},
        {"count":11,"hp":91,"speed":31.9,"gold":7,"spacingMs":740,"runners":true,"tanks":false},
        {"count":12,"hp":112,"speed":34.15,"gold":8,"spacingMs":720,"runners":true,"tanks":true},
        {"count":15,"hp":132,"speed":36.4,"gold":9,"spacingMs":700,"runners":true,"tanks":true},
        {"count":16,"hp":153,"speed":38.65,"gold":9,"spacingMs":680,"runners":true,"tanks":true},
        {"count":17,"hp":182,"speed":42.1,"gold":10,"spacingMs":660,"runners":true,"tanks":true},
        {"count":19,"hp":202,"speed":44.35,"gold":11,"spacingMs":640,"runners":true,"tanks":true},
    ] },
    { id:94, name:"Master IV", map:12, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":50,"speed":27.55,"gold":6,"spacingMs":775,"runners":false,"tanks":false},
        {"count":10,"hp":71,"speed":29.8,"gold":7,"spacingMs":755,"runners":false,"tanks":false},
        {"count":11,"hp":91,"speed":32.05,"gold":7,"spacingMs":735,"runners":true,"tanks":false},
        {"count":12,"hp":112,"speed":34.3,"gold":8,"spacingMs":715,"runners":true,"tanks":true},
        {"count":15,"hp":133,"speed":36.55,"gold":9,"spacingMs":695,"runners":true,"tanks":true},
        {"count":16,"hp":153,"speed":38.8,"gold":9,"spacingMs":675,"runners":true,"tanks":true},
        {"count":17,"hp":182,"speed":42.25,"gold":10,"spacingMs":655,"runners":true,"tanks":true},
        {"count":18,"hp":203,"speed":44.5,"gold":11,"spacingMs":635,"runners":true,"tanks":true},
    ] },
    { id:95, name:"Master V", map:3, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":48,"speed":27.7,"gold":6,"spacingMs":770,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":29.95,"gold":7,"spacingMs":750,"runners":false,"tanks":false},
        {"count":11,"hp":89,"speed":32.2,"gold":7,"spacingMs":730,"runners":true,"tanks":false},
        {"count":12,"hp":110,"speed":34.45,"gold":8,"spacingMs":710,"runners":true,"tanks":true},
        {"count":15,"hp":131,"speed":36.7,"gold":9,"spacingMs":690,"runners":true,"tanks":true},
        {"count":16,"hp":151,"speed":38.95,"gold":9,"spacingMs":670,"runners":true,"tanks":true},
        {"count":17,"hp":180,"speed":42.4,"gold":10,"spacingMs":650,"runners":true,"tanks":true},
        {"count":18,"hp":201,"speed":44.65,"gold":11,"spacingMs":630,"runners":true,"tanks":true},
    ] },
    { id:96, name:"Master VI", map:8, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":49,"speed":27.25,"gold":6,"spacingMs":765,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":29.5,"gold":7,"spacingMs":745,"runners":false,"tanks":false},
        {"count":11,"hp":90,"speed":31.75,"gold":7,"spacingMs":725,"runners":true,"tanks":false},
        {"count":12,"hp":111,"speed":34,"gold":8,"spacingMs":705,"runners":true,"tanks":true},
        {"count":15,"hp":131,"speed":36.25,"gold":9,"spacingMs":685,"runners":true,"tanks":true},
        {"count":16,"hp":152,"speed":38.5,"gold":9,"spacingMs":665,"runners":true,"tanks":true},
        {"count":17,"hp":181,"speed":41.95,"gold":10,"spacingMs":645,"runners":true,"tanks":true},
        {"count":19,"hp":201,"speed":44.2,"gold":11,"spacingMs":625,"runners":true,"tanks":true},
    ] },
    { id:97, name:"Master VII", map:14, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":49,"speed":27.4,"gold":6,"spacingMs":760,"runners":false,"tanks":false},
        {"count":10,"hp":70,"speed":29.65,"gold":7,"spacingMs":740,"runners":false,"tanks":false},
        {"count":11,"hp":90,"speed":31.9,"gold":7,"spacingMs":720,"runners":true,"tanks":false},
        {"count":12,"hp":111,"speed":34.15,"gold":8,"spacingMs":700,"runners":true,"tanks":true},
        {"count":15,"hp":132,"speed":36.4,"gold":9,"spacingMs":680,"runners":true,"tanks":true},
        {"count":16,"hp":152,"speed":38.65,"gold":9,"spacingMs":660,"runners":true,"tanks":true},
        {"count":17,"hp":181,"speed":42.1,"gold":10,"spacingMs":640,"runners":true,"tanks":true},
        {"count":18,"hp":202,"speed":44.35,"gold":11,"spacingMs":620,"runners":true,"tanks":true},
    ] },
    { id:98, name:"Master VIII", map:11, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":50,"speed":27.55,"gold":6,"spacingMs":790,"runners":false,"tanks":false},
        {"count":10,"hp":70,"speed":29.8,"gold":7,"spacingMs":770,"runners":false,"tanks":false},
        {"count":11,"hp":91,"speed":32.05,"gold":7,"spacingMs":750,"runners":true,"tanks":false},
        {"count":12,"hp":112,"speed":34.3,"gold":8,"spacingMs":730,"runners":true,"tanks":true},
        {"count":15,"hp":132,"speed":36.55,"gold":9,"spacingMs":710,"runners":true,"tanks":true},
        {"count":16,"hp":153,"speed":38.8,"gold":9,"spacingMs":690,"runners":true,"tanks":true},
        {"count":17,"hp":182,"speed":42.25,"gold":10,"spacingMs":670,"runners":true,"tanks":true},
        {"count":18,"hp":202,"speed":44.5,"gold":11,"spacingMs":650,"runners":true,"tanks":true},
    ] },
    { id:99, name:"Master IX", map:13, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":50,"speed":27.7,"gold":6,"spacingMs":785,"runners":false,"tanks":false},
        {"count":10,"hp":71,"speed":29.95,"gold":7,"spacingMs":765,"runners":false,"tanks":false},
        {"count":11,"hp":91,"speed":32.2,"gold":7,"spacingMs":745,"runners":true,"tanks":false},
        {"count":12,"hp":112,"speed":34.45,"gold":8,"spacingMs":725,"runners":true,"tanks":true},
        {"count":15,"hp":133,"speed":36.7,"gold":9,"spacingMs":705,"runners":true,"tanks":true},
        {"count":16,"hp":153,"speed":38.95,"gold":9,"spacingMs":685,"runners":true,"tanks":true},
        {"count":17,"hp":182,"speed":42.4,"gold":10,"spacingMs":665,"runners":true,"tanks":true},
        {"count":19,"hp":203,"speed":44.65,"gold":11,"spacingMs":645,"runners":true,"tanks":true},
    ] },
    { id:100, name:"Grand Master", map:15, startGold:55, lives:10, wavePlan: [
        {"count":9,"hp":48,"speed":27.25,"gold":6,"spacingMs":780,"runners":false,"tanks":false},
        {"count":10,"hp":69,"speed":29.5,"gold":7,"spacingMs":760,"runners":false,"tanks":false},
        {"count":11,"hp":89,"speed":31.75,"gold":7,"spacingMs":740,"runners":true,"tanks":false},
        {"count":12,"hp":110,"speed":34,"gold":8,"spacingMs":720,"runners":true,"tanks":true},
        {"count":15,"hp":131,"speed":36.25,"gold":9,"spacingMs":700,"runners":true,"tanks":true},
        {"count":17,"hp":157,"speed":38.5,"gold":9,"spacingMs":680,"runners":true,"tanks":true},
        {"count":18,"hp":186,"speed":41.95,"gold":10,"spacingMs":660,"runners":true,"tanks":true},
        {"count":22,"hp":248,"speed":46.2,"gold":11,"spacingMs":640,"runners":true,"tanks":true},
    ] },
];

/** Deterministic endless generator for 101+, ported from the legacy `generateEndlessLevel`. */
export function generateEndlessLevel(levelNum: number): TowerGuardLevelData {
  const level = Math.max(1, Math.floor(Number(levelNum) || 1));
  const rand = mulberry32((level * 2654435761) >>> 0);
  const map = generateMap(rand);
  const n = level - CAMPAIGN_LEVELS;
  const startGold = clamp(55 - Math.floor(n / 8), 35, 55);
  const lives = clamp(10 - Math.floor(n / 20), 6, 10);
  const hpMul = 1.72 + n * 0.03;
  const speedMul = 1.25 + n * 0.008;
  const countAdd = 3 + Math.floor(n / 5);
  const spacingBase = Math.max(620, 850 - n * 6);
  const wavePlan: WavePlanEntry[] = [];
  for (let w = 1; w <= WAVES; w += 1) {
    const base = baseWaveDef(w);
    wavePlan.push({
      count: Math.max(4, base.count + countAdd + (w >= 6 ? Math.floor(n / 10) : 0)),
      hp: Math.max(10, Math.round(base.hp * hpMul + w * n * 0.4)),
      speed: Number(Math.max(12, base.speed * speedMul + (w >= 7 ? n * 0.05 : 0)).toFixed(2)),
      gold: Math.max(3, Math.round(base.gold * (0.85 - Math.min(0.2, n * 0.002)))),
      spacingMs: Math.max(480, Math.round(spacingBase - w * 18 - (n % 5) * 10)),
      runners: true,
      tanks: w >= 3,
    });
  }
  if (n % 10 === 0) {
    const last = wavePlan[WAVES - 1];
    if (last) {
      last.hp = Math.round(last.hp * 1.15);
      last.count += 2;
    }
  }
  return {
    id: level,
    name: `Endless ${level}`,
    map: 0,
    mapName: map.name,
    waypoints: map.waypoints,
    startGold,
    lives,
    wavePlan,
    endless: true,
  };
}

/** Level payload for a 1-based campaign index (static 1-100, generated 101+). */
export function levelData(index: number): TowerGuardLevelData {
  return getLevel(towerGuardCampaign, Math.max(1, Math.floor(Number(index) || 1))).data;
}

export function levelLabel(index: number): string {
  const data = levelData(index);
  return index > CAMPAIGN_LEVELS
    ? `Endless ${index} - ${data.mapName ?? "Map"}`
    : `Level ${data.id} - ${data.name}`;
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const towerGuardCampaign: LevelCampaign<TowerGuardLevelData> = defineCampaign({
  gameId: GAME_ID,
  levels: staticLevels(GAME_ID, LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index): LevelEnvelope<TowerGuardLevelData> {
    return {
      id: `${GAME_ID}-endless-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
});

/* -------------------------------- validator ------------------------------- */

export function validateTowerGuardLevel(
  data: TowerGuardLevelData,
  index: number,
): LevelProblem[] {
  const problems: LevelProblem[] = [];
  const push = (
    code: string,
    message: string,
    severity: LevelProblem["severity"] = "error",
  ): void => {
    problems.push({ severity, code, message });
  };

  if (!Number.isInteger(data.id) || data.id !== index) {
    push("tower-guard/id", `Level id ${String(data.id)} does not match index ${index}.`);
  }
  if (typeof data.name !== "string" || data.name.trim() === "") {
    push("tower-guard/name", "Level name is empty.");
  }

  let waypoints: readonly Coord[] | null = null;
  if (data.waypoints) {
    waypoints = data.waypoints;
    if (!Array.isArray(data.waypoints) || data.waypoints.length < 2) {
      push("tower-guard/waypoints", "Endless level needs at least two waypoints.");
      waypoints = null;
    }
  } else if (!Number.isInteger(data.map) || data.map < 0 || data.map >= MAPS.length) {
    push("tower-guard/map", `Map index ${String(data.map)} outside 0..${MAPS.length - 1}.`);
  }

  if (waypoints) {
    let previous: Coord | null = null;
    for (const point of waypoints) {
      if (
        !Array.isArray(point) ||
        point.length !== 2 ||
        !Number.isInteger(point[0]) ||
        !Number.isInteger(point[1]) ||
        point[0] < 0 ||
        point[0] >= COLS ||
        point[1] < 0 ||
        point[1] >= ROWS
      ) {
        push("tower-guard/waypoint", `Waypoint ${JSON.stringify(point)} is outside the board.`);
        continue;
      }
      if (previous && previous[0] !== point[0] && previous[1] !== point[1]) {
        push("tower-guard/waypoint-turn", "Waypoints must move in straight horizontal or vertical runs.");
      }
      previous = point;
    }
    const first = waypoints[0];
    const last = waypoints[waypoints.length - 1];
    if (first && last && first[0] === last[0] && first[1] === last[1]) {
      push("tower-guard/waypoints", "Start and exit must be different cells.");
    }
  }

  if (!Number.isFinite(data.startGold) || data.startGold < 0 || data.startGold > 1000) {
    push("tower-guard/start-gold", `startGold ${String(data.startGold)} outside 0..1000.`);
  }
  if (!Number.isInteger(data.lives) || data.lives < 1 || data.lives > 999) {
    push("tower-guard/lives", `lives ${String(data.lives)} outside 1..999.`);
  }
  if (!Array.isArray(data.wavePlan) || data.wavePlan.length !== WAVES) {
    push("tower-guard/waves", `Expected ${WAVES} wave entries, got ${data.wavePlan?.length ?? 0}.`);
  } else {
    data.wavePlan.forEach((wave, position) => {
      const tag = `wave ${position + 1}`;
      if (!Number.isInteger(wave.count) || wave.count < 1 || wave.count > 10000) {
        push("tower-guard/wave-count", `${tag}: count ${String(wave.count)} outside 1..10000.`);
      }
      if (!Number.isFinite(wave.hp) || wave.hp < 1 || wave.hp > 1e9) {
        push("tower-guard/wave-hp", `${tag}: hp ${String(wave.hp)} outside 1..1e9.`);
      }
      if (!Number.isFinite(wave.speed) || wave.speed < 1 || wave.speed > 2000) {
        push("tower-guard/wave-speed", `${tag}: speed ${String(wave.speed)} outside 1..2000.`);
      }
      if (!Number.isFinite(wave.gold) || wave.gold < 0 || wave.gold > 10000) {
        push("tower-guard/wave-gold", `${tag}: gold ${String(wave.gold)} outside 0..10000.`);
      }
      if (!Number.isFinite(wave.spacingMs) || wave.spacingMs < 100 || wave.spacingMs > 10000) {
        push("tower-guard/wave-spacing", `${tag}: spacing ${String(wave.spacingMs)} outside 100..10000.`);
      }
      if (typeof wave.runners !== "boolean" || typeof wave.tanks !== "boolean") {
        push("tower-guard/wave-flags", `${tag}: runners/tanks must be booleans.`);
      }
    });
  }
  return problems;
}

export interface SolverResult {
  won: boolean;
  wave: number;
  lives: number;
  towers: number;
  steps: number;
}

const SIM_STEP_MS = 120;

/** Greedy auto-player used as the solvability proof (deterministic). */
export function simulateLevel(level: TowerGuardLevelData, maxSteps = 20000): SolverResult {
  let state = newMatch(level, level.id);
  let steps = 0;
  while (!state.over && steps < maxSteps) {
    steps += 1;
    if (state.phase === "build") {
      let guard = 0;
      while (!state.over && state.phase === "build" && guard < 400) {
        guard += 1;
        if (state.ready[0] && state.ready[1]) break;
        const seat: 0 | 1 = state.ready[state.turn] ? (state.turn === 0 ? 1 : 0) : state.turn;
        const option = bestBuildOption(state, seat);
        if (option && state.gold[seat] >= (state.cheats.free ? 0 : TOWERS[option.t].cost)) {
          applyAction(state, { type: "build", c: option.c, r: option.r, t: option.t }, seat);
        } else {
          applyAction(state, { type: "ready" }, seat);
        }
      }
      continue;
    }
    state = stepSim(state, SIM_STEP_MS);
    for (const seat of [0, 1] as const) {
      let guard = 0;
      while (!state.over && guard < 3) {
        guard += 1;
        const option = bestBuildOption(state, seat);
        if (!option || state.gold[seat] < TOWERS[option.t].cost) break;
        applyAction(state, { type: "build", c: option.c, r: option.r, t: option.t }, seat);
      }
    }
    if (waveIsCleared(state)) waveCleared(state);
  }
  return {
    won: state.over && state.won,
    wave: state.wave,
    lives: state.lives,
    towers: state.towers.length,
    steps,
  };
}

export function isTowerGuardLevelSolvable(data: TowerGuardLevelData): boolean {
  if (validateTowerGuardLevel(data, data.id).some((problem) => problem.severity === "error")) {
    return false;
  }
  const geometry = geometryFor(resolveMap(data).waypoints);
  if (geometry.cells.length < 12 || geometry.total < 400) return false;
  let free = 0;
  for (let c = 0; c < COLS; c += 1) {
    for (let r = 0; r < ROWS; r += 1) {
      if (!geometry.set.has(`${c},${r}`)) free += 1;
    }
  }
  if (free < 40) return false;
  return simulateLevel(data).won;
}

export const towerGuardValidator: LevelValidator<TowerGuardLevelData> = {
  validate(level) {
    return validateTowerGuardLevel(level.data, level.index);
  },
  isSolvable(level) {
    return isTowerGuardLevelSolvable(level.data);
  },
  // No countSolutions: a tower-defense match has many valid ways to win.
};

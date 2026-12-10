/*
 * Campaign data for mini-soccer. Levels 1-100 are the legacy handcrafted
 * tuning table from Gaming/mini-soccer.js (verbatim); 101+ is the legacy
 * deterministic endless generator (seeded by level number, never Math.random()).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { type SoccerLevel, generateEndlessLevel } from "./logic";

export const CAMPAIGN_LEVELS = 100;

/* Ported verbatim from Gaming/mini-soccer.js (100 handcrafted levels). */
const LEGACY_LEVELS: readonly SoccerLevel[] = [
  { n: 1, diff: "easy", target: 1, time: 60, defs: 1, obstacles: [] },
  { n: 2, diff: "easy", target: 1, time: 60, defs: 1, obstacles: [{"x":620,"y":210,"w":44,"h":90}] },
  { n: 3, diff: "easy", target: 1, time: 58, defs: 1, obstacles: [{"x":580,"y":120,"w":40,"h":70},{"x":580,"y":330,"w":40,"h":70}] },
  { n: 4, diff: "easy", target: 1, time: 58, defs: 1, obstacles: [{"x":660,"y":200,"w":70,"h":40}] },
  { n: 5, diff: "easy", target: 2, time: 58, defs: 1, obstacles: [{"x":540,"y":230,"w":36,"h":100},{"x":700,"y":150,"w":36,"h":90}] },
  { n: 6, diff: "easy", target: 2, time: 56, defs: 1, obstacles: [{"x":600,"y":90,"w":50,"h":60},{"x":600,"y":370,"w":50,"h":60}] },
  { n: 7, diff: "easy", target: 2, time: 56, defs: 1, obstacles: [{"x":560,"y":170,"w":40,"h":120},{"x":700,"y":260,"w":50,"h":50}] },
  { n: 8, diff: "easy", target: 2, time: 55, defs: 2, obstacles: [{"x":640,"y":140,"w":45,"h":80}] },
  { n: 9, diff: "easy", target: 2, time: 55, defs: 2, obstacles: [{"x":520,"y":280,"w":60,"h":40},{"x":680,"y":180,"w":40,"h":100}] },
  { n: 10, diff: "easy", target: 2, time: 55, defs: 2, obstacles: [{"x":590,"y":220,"w":55,"h":55},{"x":720,"y":320,"w":35,"h":80}] },
  { n: 11, diff: "easy", target: 2, time: 54, defs: 2, obstacles: [{"x":550,"y":100,"w":40,"h":90},{"x":670,"y":300,"w":60,"h":45}] },
  { n: 12, diff: "easy", target: 2, time: 54, defs: 2, obstacles: [{"x":610,"y":260,"w":80,"h":35},{"x":730,"y":120,"w":35,"h":90}] },
  { n: 13, diff: "normal", target: 2, time: 54, defs: 2, obstacles: [{"x":560,"y":200,"w":45,"h":110}] },
  { n: 14, diff: "normal", target: 2, time: 52, defs: 2, obstacles: [{"x":500,"y":150,"w":50,"h":50},{"x":650,"y":300,"w":50,"h":50}] },
  { n: 15, diff: "normal", target: 2, time: 52, defs: 2, obstacles: [{"x":600,"y":110,"w":35,"h":100},{"x":600,"y":320,"w":35,"h":100}] },
  { n: 16, diff: "normal", target: 2, time: 52, defs: 2, obstacles: [{"x":540,"y":240,"w":70,"h":40},{"x":700,"y":140,"w":40,"h":70},{"x":700,"y":340,"w":40,"h":60}] },
  { n: 17, diff: "normal", target: 3, time: 55, defs: 2, obstacles: [{"x":630,"y":170,"w":50,"h":80}] },
  { n: 18, diff: "normal", target: 2, time: 50, defs: 2, obstacles: [{"x":520,"y":120,"w":45,"h":65},{"x":620,"y":280,"w":45,"h":65},{"x":730,"y":180,"w":35,"h":90}] },
  { n: 19, diff: "normal", target: 3, time: 55, defs: 2, obstacles: [{"x":580,"y":320,"w":80,"h":40},{"x":700,"y":100,"w":40,"h":80}] },
  { n: 20, diff: "normal", target: 2, time: 48, defs: 2, obstacles: [{"x":560,"y":150,"w":40,"h":60},{"x":560,"y":320,"w":40,"h":60},{"x":690,"y":230,"w":60,"h":50}] },
  { n: 21, diff: "normal", target: 2, time: 50, defs: 2, obstacles: [{"x":610,"y":90,"w":45,"h":75},{"x":610,"y":350,"w":45,"h":75},{"x":740,"y":220,"w":35,"h":70}] },
  { n: 22, diff: "normal", target: 2, time: 48, defs: 2, obstacles: [{"x":530,"y":200,"w":55,"h":55},{"x":660,"y":120,"w":40,"h":90},{"x":660,"y":330,"w":40,"h":70}] },
  { n: 23, diff: "normal", target: 2, time: 48, defs: 2, obstacles: [{"x":590,"y":260,"w":90,"h":35},{"x":500,"y":120,"w":35,"h":80},{"x":720,"y":160,"w":40,"h":60}] },
  { n: 24, diff: "normal", target: 3, time: 55, defs: 2, obstacles: [{"x":640,"y":200,"w":50,"h":100},{"x":520,"y":320,"w":60,"h":40}] },
  { n: 25, diff: "normal", target: 2, time: 46, defs: 2, obstacles: [{"x":570,"y":100,"w":40,"h":80},{"x":570,"y":340,"w":40,"h":80},{"x":700,"y":210,"w":55,"h":55}] },
  { n: 26, diff: "normal", target: 3, time: 55, defs: 2, obstacles: [{"x":550,"y":180,"w":35,"h":120},{"x":680,"y":100,"w":50,"h":50},{"x":720,"y":340,"w":50,"h":50}] },
  { n: 27, diff: "normal", target: 2, time: 45, defs: 2, obstacles: [{"x":500,"y":260,"w":70,"h":40},{"x":620,"y":140,"w":40,"h":90},{"x":740,"y":280,"w":40,"h":90}] },
  { n: 28, diff: "normal", target: 3, time: 55, defs: 3, obstacles: [{"x":600,"y":220,"w":60,"h":60}] },
  { n: 29, diff: "normal", target: 2, time: 45, defs: 3, obstacles: [{"x":540,"y":130,"w":45,"h":70},{"x":660,"y":300,"w":70,"h":40},{"x":750,"y":150,"w":35,"h":80}] },
  { n: 30, diff: "normal", target: 3, time: 52, defs: 3, obstacles: [{"x":580,"y":180,"w":40,"h":130},{"x":700,"y":240,"w":60,"h":45}] },
  { n: 31, diff: "normal", target: 2, time: 44, defs: 3, obstacles: [{"x":520,"y":100,"w":50,"h":60},{"x":520,"y":360,"w":50,"h":60},{"x":660,"y":220,"w":50,"h":70}] },
  { n: 32, diff: "normal", target: 3, time: 52, defs: 3, obstacles: [{"x":600,"y":120,"w":35,"h":90},{"x":600,"y":310,"w":35,"h":90},{"x":720,"y":200,"w":45,"h":100}] },
  { n: 33, diff: "normal", target: 2, time: 42, defs: 3, obstacles: [{"x":560,"y":250,"w":80,"h":35},{"x":680,"y":130,"w":40,"h":80},{"x":500,"y":340,"w":55,"h":45}] },
  { n: 34, diff: "normal", target: 3, time: 50, defs: 3, obstacles: [{"x":540,"y":160,"w":45,"h":100},{"x":670,"y":280,"w":45,"h":100},{"x":760,"y":170,"w":35,"h":70}] },
  { n: 35, diff: "normal", target: 3, time: 50, defs: 3, obstacles: [{"x":610,"y":90,"w":60,"h":50},{"x":610,"y":380,"w":60,"h":50},{"x":730,"y":230,"w":40,"h":80}] },
  { n: 36, diff: "normal", target: 2, time: 40, defs: 3, obstacles: [{"x":500,"y":200,"w":40,"h":120},{"x":630,"y":120,"w":60,"h":45},{"x":700,"y":320,"w":60,"h":45}] },
  { n: 37, diff: "normal", target: 3, time: 48, defs: 3, obstacles: [{"x":580,"y":150,"w":50,"h":70},{"x":580,"y":300,"w":50,"h":70},{"x":720,"y":220,"w":40,"h":80}] },
  { n: 38, diff: "normal", target: 3, time: 48, defs: 3, obstacles: [{"x":550,"y":280,"w":70,"h":40},{"x":660,"y":100,"w":40,"h":90},{"x":750,"y":300,"w":35,"h":90}] },
  { n: 39, diff: "normal", target: 3, time: 46, defs: 3, obstacles: [{"x":520,"y":140,"w":45,"h":80},{"x":640,"y":240,"w":70,"h":40},{"x":740,"y":120,"w":35,"h":80}] },
  { n: 40, diff: "normal", target: 3, time: 45, defs: 3, obstacles: [{"x":590,"y":200,"w":55,"h":55},{"x":700,"y":100,"w":40,"h":70},{"x":700,"y":350,"w":40,"h":70}] },
  { n: 41, diff: "normal", target: 3, time: 46, defs: 3, obstacles: [{"x":500,"y":180,"w":50,"h":50},{"x":620,"y":280,"w":50,"h":90},{"x":740,"y":150,"w":40,"h":90}] },
  { n: 42, diff: "normal", target: 3, time: 45, defs: 3, obstacles: [{"x":560,"y":110,"w":40,"h":100},{"x":560,"y":320,"w":40,"h":80},{"x":690,"y":220,"w":70,"h":40}] },
  { n: 43, diff: "hard", target: 3, time: 48, defs: 3, obstacles: [{"x":540,"y":230,"w":60,"h":50},{"x":680,"y":140,"w":40,"h":80}] },
  { n: 44, diff: "hard", target: 3, time: 46, defs: 3, obstacles: [{"x":600,"y":160,"w":45,"h":110},{"x":720,"y":300,"w":55,"h":45},{"x":500,"y":340,"w":45,"h":60}] },
  { n: 45, diff: "hard", target: 3, time: 45, defs: 3, obstacles: [{"x":520,"y":120,"w":55,"h":55},{"x":640,"y":260,"w":40,"h":100},{"x":750,"y":180,"w":35,"h":80}] },
  { n: 46, diff: "hard", target: 3, time: 45, defs: 3, obstacles: [{"x":580,"y":90,"w":40,"h":80},{"x":580,"y":350,"w":40,"h":80},{"x":700,"y":200,"w":60,"h":60},{"x":500,"y":230,"w":35,"h":70}] },
  { n: 47, diff: "hard", target: 3, time: 44, defs: 3, obstacles: [{"x":550,"y":200,"w":70,"h":40},{"x":660,"y":120,"w":40,"h":70},{"x":660,"y":340,"w":40,"h":70},{"x":760,"y":240,"w":35,"h":70}] },
  { n: 48, diff: "hard", target: 3, time: 44, defs: 3, obstacles: [{"x":610,"y":150,"w":35,"h":120},{"x":720,"y":100,"w":50,"h":50},{"x":500,"y":300,"w":60,"h":45},{"x":720,"y":360,"w":50,"h":50}] },
  { n: 49, diff: "hard", target: 3, time: 43, defs: 3, obstacles: [{"x":530,"y":140,"w":45,"h":90},{"x":640,"y":280,"w":80,"h":35},{"x":740,"y":160,"w":40,"h":90},{"x":590,"y":360,"w":50,"h":50}] },
  { n: 50, diff: "hard", target: 3, time: 43, defs: 3, obstacles: [{"x":570,"y":180,"w":50,"h":60},{"x":570,"y":300,"w":50,"h":60},{"x":700,"y":120,"w":40,"h":80},{"x":700,"y":320,"w":40,"h":80}] },
  { n: 51, diff: "hard", target: 3, time: 44, defs: 3, obstacles: [{"x":500,"y":100,"w":45,"h":70},{"x":600,"y":240,"w":60,"h":50},{"x":720,"y":140,"w":40,"h":100},{"x":620,"y":370,"w":70,"h":40}] },
  { n: 52, diff: "hard", target: 4, time: 52, defs: 3, obstacles: [{"x":560,"y":200,"w":40,"h":120},{"x":680,"y":120,"w":55,"h":55},{"x":680,"y":340,"w":55,"h":55}] },
  { n: 53, diff: "hard", target: 3, time: 42, defs: 3, obstacles: [{"x":540,"y":260,"w":70,"h":40},{"x":650,"y":160,"w":40,"h":90},{"x":750,"y":280,"w":35,"h":90},{"x":500,"y":120,"w":40,"h":60}] },
  { n: 54, diff: "hard", target: 4, time: 52, defs: 3, obstacles: [{"x":590,"y":100,"w":50,"h":70},{"x":590,"y":340,"w":50,"h":70},{"x":710,"y":220,"w":45,"h":80},{"x":500,"y":220,"w":35,"h":80}] },
  { n: 55, diff: "hard", target: 3, time: 40, defs: 3, obstacles: [{"x":620,"y":180,"w":55,"h":55},{"x":620,"y":300,"w":55,"h":55},{"x":740,"y":120,"w":35,"h":90},{"x":500,"y":320,"w":60,"h":45}] },
  { n: 56, diff: "hard", target: 4, time: 50, defs: 4, obstacles: [{"x":560,"y":140,"w":45,"h":80},{"x":680,"y":260,"w":70,"h":40},{"x":740,"y":340,"w":40,"h":60}] },
  { n: 57, diff: "hard", target: 3, time: 40, defs: 4, obstacles: [{"x":520,"y":200,"w":40,"h":110},{"x":640,"y":120,"w":60,"h":50},{"x":700,"y":300,"w":50,"h":80},{"x":600,"y":360,"w":45,"h":55}] },
  { n: 58, diff: "hard", target: 4, time: 50, defs: 4, obstacles: [{"x":580,"y":240,"w":80,"h":35},{"x":700,"y":140,"w":40,"h":70},{"x":500,"y":140,"w":40,"h":70},{"x":660,"y":360,"w":60,"h":45}] },
  { n: 59, diff: "hard", target: 3, time: 40, defs: 4, obstacles: [{"x":550,"y":100,"w":50,"h":60},{"x":550,"y":360,"w":50,"h":60},{"x":660,"y":210,"w":45,"h":90},{"x":760,"y":160,"w":35,"h":80}] },
  { n: 60, diff: "hard", target: 4, time: 48, defs: 4, obstacles: [{"x":600,"y":150,"w":40,"h":100},{"x":600,"y":310,"w":40,"h":70},{"x":720,"y":240,"w":55,"h":55},{"x":500,"y":260,"w":50,"h":50}] },
  { n: 61, diff: "hard", target: 3, time: 40, defs: 4, obstacles: [{"x":530,"y":180,"w":45,"h":70},{"x":630,"y":280,"w":45,"h":90},{"x":730,"y":120,"w":40,"h":80},{"x":730,"y":340,"w":40,"h":70}] },
  { n: 62, diff: "hard", target: 4, time: 48, defs: 4, obstacles: [{"x":570,"y":120,"w":40,"h":90},{"x":570,"y":320,"w":40,"h":90},{"x":690,"y":200,"w":60,"h":50},{"x":760,"y":300,"w":35,"h":80}] },
  { n: 63, diff: "hard", target: 3, time: 38, defs: 4, obstacles: [{"x":500,"y":240,"w":60,"h":45},{"x":620,"y":140,"w":40,"h":80},{"x":700,"y":280,"w":70,"h":40},{"x":750,"y":150,"w":35,"h":70}] },
  { n: 64, diff: "hard", target: 4, time: 48, defs: 4, obstacles: [{"x":560,"y":200,"w":55,"h":55},{"x":660,"y":100,"w":40,"h":80},{"x":660,"y":340,"w":40,"h":80},{"x":750,"y":230,"w":40,"h":70}] },
  { n: 65, diff: "hard", target: 3, time: 38, defs: 4, obstacles: [{"x":590,"y":160,"w":35,"h":120},{"x":700,"y":120,"w":50,"h":50},{"x":700,"y":340,"w":50,"h":50},{"x":500,"y":300,"w":55,"h":45},{"x":760,"y":240,"w":30,"h":60}] },
  { n: 66, diff: "hard", target: 4, time: 46, defs: 4, obstacles: [{"x":540,"y":130,"w":50,"h":70},{"x":640,"y":260,"w":50,"h":90},{"x":740,"y":170,"w":40,"h":80},{"x":600,"y":380,"w":70,"h":35}] },
  { n: 67, diff: "hard", target: 4, time: 46, defs: 4, obstacles: [{"x":520,"y":280,"w":70,"h":40},{"x":620,"y":160,"w":40,"h":90},{"x":720,"y":290,"w":50,"h":70},{"x":700,"y":110,"w":45,"h":55}] },
  { n: 68, diff: "hard", target: 3, time: 36, defs: 4, obstacles: [{"x":580,"y":100,"w":45,"h":75},{"x":580,"y":340,"w":45,"h":75},{"x":690,"y":220,"w":60,"h":60},{"x":500,"y":210,"w":35,"h":90},{"x":760,"y":130,"w":35,"h":70}] },
  { n: 69, diff: "hard", target: 4, time: 45, defs: 4, obstacles: [{"x":550,"y":200,"w":60,"h":50},{"x":670,"y":120,"w":40,"h":80},{"x":670,"y":330,"w":40,"h":80},{"x":760,"y":240,"w":35,"h":80}] },
  { n: 70, diff: "hard", target: 4, time: 45, defs: 4, obstacles: [{"x":600,"y":180,"w":50,"h":60},{"x":600,"y":300,"w":50,"h":60},{"x":720,"y":140,"w":40,"h":90},{"x":500,"y":140,"w":45,"h":70},{"x":720,"y":340,"w":40,"h":60}] },
  { n: 71, diff: "hard", target: 4, time: 44, defs: 4, obstacles: [{"x":530,"y":120,"w":50,"h":60},{"x":630,"y":250,"w":45,"h":100},{"x":740,"y":160,"w":40,"h":80},{"x":560,"y":350,"w":70,"h":40}] },
  { n: 72, diff: "hard", target: 4, time: 44, defs: 4, obstacles: [{"x":570,"y":150,"w":40,"h":100},{"x":570,"y":320,"w":40,"h":70},{"x":690,"y":220,"w":70,"h":40},{"x":760,"y":320,"w":35,"h":80},{"x":500,"y":240,"w":35,"h":60}] },
  { n: 73, diff: "hard", target: 4, time: 42, defs: 4, obstacles: [{"x":610,"y":100,"w":45,"h":80},{"x":610,"y":340,"w":45,"h":80},{"x":720,"y":200,"w":50,"h":90},{"x":500,"y":180,"w":55,"h":50},{"x":500,"y":320,"w":55,"h":50}] },
  { n: 74, diff: "hard", target: 4, time: 42, defs: 4, obstacles: [{"x":550,"y":240,"w":70,"h":40},{"x":660,"y":130,"w":40,"h":90},{"x":660,"y":320,"w":40,"h":80},{"x":760,"y":220,"w":35,"h":90}] },
  { n: 75, diff: "hard", target: 4, time: 42, defs: 4, obstacles: [{"x":590,"y":180,"w":55,"h":55},{"x":590,"y":300,"w":55,"h":55},{"x":710,"y":120,"w":40,"h":80},{"x":710,"y":340,"w":40,"h":70},{"x":500,"y":240,"w":40,"h":60}] },
  { n: 76, diff: "hard", target: 4, time: 40, defs: 4, obstacles: [{"x":520,"y":140,"w":45,"h":80},{"x":640,"y":260,"w":60,"h":50},{"x":740,"y":150,"w":40,"h":90},{"x":600,"y":370,"w":80,"h":35},{"x":500,"y":320,"w":45,"h":60}] },
  { n: 77, diff: "hard", target: 4, time: 40, defs: 4, obstacles: [{"x":560,"y":100,"w":40,"h":90},{"x":560,"y":330,"w":40,"h":90},{"x":670,"y":200,"w":50,"h":100},{"x":760,"y":120,"w":35,"h":80},{"x":760,"y":340,"w":35,"h":70}] },
  { n: 78, diff: "hard", target: 4, time: 40, defs: 4, obstacles: [{"x":600,"y":140,"w":35,"h":110},{"x":700,"y":260,"w":70,"h":40},{"x":500,"y":220,"w":50,"h":50},{"x":720,"y":360,"w":50,"h":50},{"x":520,"y":350,"w":45,"h":55}] },
  { n: 79, diff: "hard", target: 5, time: 50, defs: 4, obstacles: [{"x":540,"y":180,"w":50,"h":70},{"x":650,"y":120,"w":40,"h":80},{"x":650,"y":320,"w":40,"h":80},{"x":750,"y":240,"w":40,"h":80}] },
  { n: 80, diff: "hard", target: 4, time: 38, defs: 4, obstacles: [{"x":580,"y":220,"w":60,"h":50},{"x":700,"y":120,"w":40,"h":80},{"x":700,"y":320,"w":40,"h":80},{"x":500,"y":130,"w":45,"h":70},{"x":500,"y":330,"w":45,"h":70}] },
  { n: 81, diff: "hard", target: 4, time: 40, defs: 4, obstacles: [{"x":520,"y":100,"w":50,"h":65},{"x":520,"y":360,"w":50,"h":65},{"x":620,"y":200,"w":45,"h":110},{"x":730,"y":150,"w":40,"h":80},{"x":730,"y":320,"w":40,"h":80}] },
  { n: 82, diff: "hard", target: 5, time: 50, defs: 4, obstacles: [{"x":560,"y":160,"w":40,"h":100},{"x":660,"y":260,"w":70,"h":40},{"x":750,"y":140,"w":35,"h":90},{"x":600,"y":360,"w":60,"h":45}] },
  { n: 83, diff: "hard", target: 4, time: 38, defs: 4, obstacles: [{"x":540,"y":240,"w":60,"h":45},{"x":650,"y":130,"w":40,"h":90},{"x":650,"y":330,"w":40,"h":70},{"x":750,"y":240,"w":40,"h":90},{"x":500,"y":120,"w":40,"h":70}] },
  { n: 84, diff: "hard", target: 5, time: 48, defs: 4, obstacles: [{"x":590,"y":120,"w":50,"h":70},{"x":590,"y":330,"w":50,"h":70},{"x":700,"y":220,"w":55,"h":70},{"x":500,"y":220,"w":40,"h":80}] },
  { n: 85, diff: "hard", target: 4, time: 38, defs: 4, obstacles: [{"x":570,"y":180,"w":45,"h":70},{"x":570,"y":310,"w":45,"h":70},{"x":690,"y":140,"w":40,"h":90},{"x":690,"y":320,"w":40,"h":70},{"x":760,"y":230,"w":35,"h":70}] },
  { n: 86, diff: "hard", target: 5, time: 48, defs: 4, obstacles: [{"x":530,"y":150,"w":45,"h":80},{"x":630,"y":270,"w":60,"h":45},{"x":730,"y":160,"w":40,"h":100},{"x":620,"y":370,"w":70,"h":35},{"x":500,"y":320,"w":50,"h":50}] },
  { n: 87, diff: "hard", target: 4, time: 36, defs: 4, obstacles: [{"x":600,"y":100,"w":40,"h":85},{"x":600,"y":340,"w":40,"h":85},{"x":700,"y":200,"w":60,"h":60},{"x":500,"y":200,"w":45,"h":100},{"x":760,"y":130,"w":35,"h":80}] },
  { n: 88, diff: "hard", target: 5, time: 48, defs: 4, obstacles: [{"x":560,"y":130,"w":50,"h":60},{"x":560,"y":330,"w":50,"h":60},{"x":670,"y":230,"w":45,"h":90},{"x":750,"y":160,"w":35,"h":80},{"x":750,"y":330,"w":35,"h":70}] },
  { n: 89, diff: "hard", target: 4, time: 36, defs: 4, obstacles: [{"x":520,"y":200,"w":45,"h":110},{"x":640,"y":120,"w":55,"h":55},{"x":640,"y":340,"w":55,"h":55},{"x":730,"y":230,"w":50,"h":70},{"x":580,"y":360,"w":50,"h":45}] },
  { n: 90, diff: "hard", target: 5, time: 46, defs: 4, obstacles: [{"x":580,"y":160,"w":40,"h":100},{"x":580,"y":300,"w":40,"h":70},{"x":690,"y":120,"w":50,"h":60},{"x":690,"y":340,"w":50,"h":60},{"x":760,"y":240,"w":35,"h":70}] },
  { n: 91, diff: "hard", target: 5, time: 46, defs: 4, obstacles: [{"x":540,"y":120,"w":50,"h":70},{"x":540,"y":330,"w":50,"h":70},{"x":650,"y":210,"w":45,"h":100},{"x":740,"y":140,"w":40,"h":80},{"x":740,"y":320,"w":40,"h":80}] },
  { n: 92, diff: "hard", target: 5, time: 45, defs: 4, obstacles: [{"x":560,"y":200,"w":60,"h":50},{"x":660,"y":120,"w":40,"h":80},{"x":660,"y":330,"w":40,"h":80},{"x":750,"y":220,"w":40,"h":90},{"x":500,"y":300,"w":45,"h":70}] },
  { n: 93, diff: "hard", target: 5, time: 45, defs: 4, obstacles: [{"x":520,"y":140,"w":45,"h":90},{"x":620,"y":260,"w":55,"h":60},{"x":720,"y":140,"w":40,"h":90},{"x":720,"y":330,"w":40,"h":70},{"x":590,"y":370,"w":70,"h":35}] },
  { n: 94, diff: "hard", target: 5, time: 44, defs: 4, obstacles: [{"x":590,"y":110,"w":45,"h":80},{"x":590,"y":340,"w":45,"h":80},{"x":700,"y":200,"w":50,"h":90},{"x":500,"y":230,"w":45,"h":70},{"x":760,"y":130,"w":35,"h":70}] },
  { n: 95, diff: "hard", target: 5, time: 44, defs: 4, obstacles: [{"x":550,"y":170,"w":40,"h":100},{"x":640,"y":280,"w":70,"h":40},{"x":740,"y":160,"w":40,"h":90},{"x":660,"y":360,"w":60,"h":45},{"x":500,"y":340,"w":45,"h":60}] },
  { n: 96, diff: "hard", target: 5, time: 43, defs: 4, obstacles: [{"x":570,"y":120,"w":50,"h":70},{"x":570,"y":330,"w":50,"h":70},{"x":680,"y":220,"w":45,"h":90},{"x":760,"y":140,"w":35,"h":80},{"x":760,"y":320,"w":35,"h":80}] },
  { n: 97, diff: "hard", target: 5, time: 42, defs: 4, obstacles: [{"x":530,"y":200,"w":45,"h":110},{"x":630,"y":130,"w":50,"h":60},{"x":630,"y":340,"w":50,"h":60},{"x":730,"y":230,"w":50,"h":80},{"x":700,"y":120,"w":40,"h":55}] },
  { n: 98, diff: "hard", target: 5, time: 42, defs: 4, obstacles: [{"x":560,"y":150,"w":40,"h":100},{"x":560,"y":310,"w":40,"h":90},{"x":670,"y":200,"w":60,"h":60},{"x":750,"y":130,"w":35,"h":90},{"x":750,"y":320,"w":35,"h":80}] },
  { n: 99, diff: "hard", target: 5, time: 40, defs: 4, obstacles: [{"x":520,"y":120,"w":50,"h":70},{"x":520,"y":340,"w":50,"h":70},{"x":620,"y":220,"w":50,"h":90},{"x":720,"y":140,"w":45,"h":80},{"x":720,"y":320,"w":45,"h":80}] },
  { n: 100, diff: "hard", target: 5, time: 40, defs: 4, obstacles: [{"x":540,"y":160,"w":45,"h":90},{"x":540,"y":310,"w":45,"h":80},{"x":650,"y":120,"w":40,"h":80},{"x":650,"y":320,"w":40,"h":90},{"x":740,"y":210,"w":50,"h":90}] },
];

function difficultyFor(index: number): number {
  return Math.max(1, Math.min(10, 1 + Math.floor((index - 1) / 10)));
}

export const miniSoccerCampaign: LevelCampaign<SoccerLevel> = {
  gameId: "mini-soccer",
  levels: staticLevels("mini-soccer", LEGACY_LEVELS, { difficulty: difficultyFor }),
  generate(index) {
    return {
      id: `mini-soccer-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

export function levelConfig(index: number): SoccerLevel {
  const n = Math.max(1, Math.floor(Number(index) || 1));
  return getLevel(miniSoccerCampaign, n).data;
}

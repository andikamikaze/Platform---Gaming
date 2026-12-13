/*
 * Campaign data for ludo. Levels 1-100 are the handcrafted scenarios ported
 * verbatim from Gaming/ludo.js; 101+ is the legacy deterministic endless
 * generator (seeded mulberry32, never Math.random).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import {
  type LudoAiConfig,
  type LudoLevelData,
  type LudoObjective,
  mulberry32,
  normalizeAi,
  normalizeObjective,
  normalizeSetup,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

interface LegacyLevel {
  name: string;
  setup: { red: number[]; blue: number[] };
  ai: LudoAiConfig;
  objective: { type: string; count?: number };
  tip: string;
}

/* Extracted verbatim from the LEVELS table in Gaming/ludo.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  {"name":"First Roll","setup":{"red":[-1,-1,-1,-1],"blue":[-1,-1,-1,-1]},"ai":{"jitter":18,"captureW":40,"finishW":70,"enterW":10,"releaseW":25,"safeW":6,"threatW":2},"objective":{"type":"win"},"tip":"Roll a 6 to leave the yard. Race all pawns home."},
  {"name":"Open Yard","setup":{"red":[0,-1,-1,-1],"blue":[-1,-1,-1,-1]},"ai":{"jitter":18,"captureW":40,"finishW":70,"enterW":10,"releaseW":25,"safeW":6,"threatW":2},"objective":{"type":"win"},"tip":"You start with one pawn out. Keep momentum."},
  {"name":"Two Runners","setup":{"red":[0,0,-1,-1],"blue":[-1,-1,-1,-1]},"ai":{"jitter":16,"captureW":45,"finishW":75,"enterW":12,"releaseW":28,"safeW":6,"threatW":2},"objective":{"type":"win"},"tip":"Two pawns out gives you options."},
  {"name":"Safe Steps","setup":{"red":[-1,-1,-1,-1],"blue":[-1,-1,-1,-1]},"ai":{"jitter":16,"captureW":45,"finishW":75,"enterW":14,"releaseW":30,"safeW":8,"threatW":3},"objective":{"type":"win"},"tip":"Land on star cells to stay safe."},
  {"name":"First Capture","setup":{"red":[10,-1,-1,-1],"blue":[0,-1,-1,-1]},"ai":{"jitter":15,"captureW":50,"finishW":75,"enterW":16,"releaseW":32,"safeW":8,"threatW":3},"objective":{"type":"capture","count":1},"tip":"Capture 1 enemy pawn to clear this level."},
  {"name":"Quick Home","setup":{"red":[48,-1,-1,-1],"blue":[-1,-1,-1,-1]},"ai":{"jitter":15,"captureW":50,"finishW":80,"enterW":16,"releaseW":35,"safeW":8,"threatW":3},"objective":{"type":"home","count":1},"tip":"Bring 1 pawn home."},
  {"name":"Double Start","setup":{"red":[0,5,-1,-1],"blue":[-1,-1,-1,-1]},"ai":{"jitter":14,"captureW":55,"finishW":80,"enterW":18,"releaseW":35,"safeW":8,"threatW":3},"objective":{"type":"win"},"tip":"Two pawns on the track. Plan your race."},
  {"name":"Lucky Six","setup":{"red":[-1,-1,-1,-1],"blue":[-1,-1,-1,-1]},"ai":{"jitter":14,"captureW":55,"finishW":80,"enterW":18,"releaseW":38,"safeW":9,"threatW":3},"objective":{"type":"win"},"tip":"A 6 gives an extra roll. Use it well."},
  {"name":"The Chase","setup":{"red":[20,-1,-1,-1],"blue":[10,-1,-1,-1]},"ai":{"jitter":13,"captureW":60,"finishW":82,"enterW":20,"releaseW":38,"safeW":9,"threatW":4},"objective":{"type":"win"},"tip":"You lead the chase. Don't get caught."},
  {"name":"Milestone I","setup":{"red":[0,-1,-1,-1],"blue":[0,-1,-1,-1]},"ai":{"jitter":13,"captureW":60,"finishW":85,"enterW":20,"releaseW":40,"safeW":10,"threatW":4},"objective":{"type":"win"},"tip":"Even start. Win your first real duel."},
  {"name":"Side by Side","setup":{"red":[5,-1,-1,-1],"blue":[5,-1,-1,-1]},"ai":{"jitter":12,"captureW":65,"finishW":85,"enterW":20,"releaseW":40,"safeW":10,"threatW":4},"objective":{"type":"win"},"tip":"Neck and neck."},
  {"name":"Blue Awake","setup":{"red":[-1,-1,-1,-1],"blue":[0,-1,-1,-1]},"ai":{"jitter":12,"captureW":65,"finishW":85,"enterW":20,"releaseW":42,"safeW":10,"threatW":4},"objective":{"type":"win"},"tip":"Blue starts with a pawn out."},
  {"name":"Capture Practice","setup":{"red":[8,-1,-1,-1],"blue":[2,-1,-1,-1]},"ai":{"jitter":12,"captureW":70,"finishW":85,"enterW":20,"releaseW":42,"safeW":10,"threatW":5},"objective":{"type":"capture","count":1},"tip":"Capture 1 pawn to clear the level."},
  {"name":"Home Stretch","setup":{"red":[45,-1,-1,-1],"blue":[-1,-1,-1,-1]},"ai":{"jitter":11,"captureW":70,"finishW":90,"enterW":22,"releaseW":42,"safeW":10,"threatW":5},"objective":{"type":"home","count":1},"tip":"One pawn near home. Finish it."},
  {"name":"Two vs One","setup":{"red":[0,8,-1,-1],"blue":[0,-1,-1,-1]},"ai":{"jitter":11,"captureW":70,"finishW":90,"enterW":22,"releaseW":44,"safeW":10,"threatW":5},"objective":{"type":"win"},"tip":"Use your extra pawn wisely."},
  {"name":"Star Hopper","setup":{"red":[13,-1,-1,-1],"blue":[0,-1,-1,-1]},"ai":{"jitter":11,"captureW":75,"finishW":90,"enterW":22,"releaseW":44,"safeW":11,"threatW":5},"objective":{"type":"win"},"tip":"Safe stars can save your race."},
  {"name":"Bump Road","setup":{"red":[12,-1,-1,-1],"blue":[6,-1,-1,-1]},"ai":{"jitter":10,"captureW":80,"finishW":90,"enterW":22,"releaseW":44,"safeW":11,"threatW":5},"objective":{"type":"capture","count":1},"tip":"Catch Blue on the road."},
  {"name":"Steady Pace","setup":{"red":[0,13,-1,-1],"blue":[0,0,-1,-1]},"ai":{"jitter":10,"captureW":80,"finishW":90,"enterW":24,"releaseW":45,"safeW":11,"threatW":5},"objective":{"type":"win"},"tip":"Blue has two pawns out too."},
  {"name":"Long Run","setup":{"red":[30,-1,-1,-1],"blue":[20,-1,-1,-1]},"ai":{"jitter":10,"captureW":85,"finishW":92,"enterW":24,"releaseW":45,"safeW":11,"threatW":6},"objective":{"type":"win"},"tip":"A long race with a small lead."},
  {"name":"Milestone II","setup":{"red":[0,0,-1,-1],"blue":[0,0,-1,-1]},"ai":{"jitter":10,"captureW":85,"finishW":92,"enterW":24,"releaseW":45,"safeW":12,"threatW":6},"objective":{"type":"win"},"tip":"Two on two. Solid duel."},
  {"name":"Blue Pressure","setup":{"red":[-1,-1,-1,-1],"blue":[0,5,-1,-1]},"ai":{"jitter":9,"captureW":90,"finishW":92,"enterW":24,"releaseW":46,"safeW":12,"threatW":6},"objective":{"type":"win"},"tip":"Blue starts ahead. Catch up."},
  {"name":"Yard Breakout","setup":{"red":[-1,-1,-1,-1],"blue":[8,-1,-1,-1]},"ai":{"jitter":9,"captureW":90,"finishW":92,"enterW":24,"releaseW":46,"safeW":12,"threatW":6},"objective":{"type":"win"},"tip":"Get out fast and race."},
  {"name":"Home Double","setup":{"red":[48,50,-1,-1],"blue":[30,-1,-1,-1]},"ai":{"jitter":9,"captureW":90,"finishW":95,"enterW":24,"releaseW":46,"safeW":12,"threatW":6},"objective":{"type":"home","count":2},"tip":"Bring 2 pawns home."},
  {"name":"Hunter","setup":{"red":[6,-1,-1,-1],"blue":[4,-1,-1,-1]},"ai":{"jitter":9,"captureW":95,"finishW":92,"enterW":24,"releaseW":46,"safeW":12,"threatW":6},"objective":{"type":"capture","count":1},"tip":"One capture changes everything."},
  {"name":"Mid Track","setup":{"red":[25,10,-1,-1],"blue":[18,0,-1,-1]},"ai":{"jitter":9,"captureW":95,"finishW":92,"enterW":24,"releaseW":48,"safeW":12,"threatW":6},"objective":{"type":"win"},"tip":"Mid-game scramble."},
  {"name":"Blue Scout","setup":{"red":[0,-1,-1,-1],"blue":[18,-1,-1,-1]},"ai":{"jitter":8,"captureW":95,"finishW":94,"enterW":26,"releaseW":48,"safeW":12,"threatW":7},"objective":{"type":"win"},"tip":"Blue has a scout far ahead."},
  {"name":"Three Out","setup":{"red":[0,8,13,-1],"blue":[0,8,-1,-1]},"ai":{"jitter":8,"captureW":95,"finishW":94,"enterW":26,"releaseW":48,"safeW":12,"threatW":7},"objective":{"type":"win"},"tip":"Three pawns active. Manage the board."},
  {"name":"Corner Trap","setup":{"red":[24,-1,-1,-1],"blue":[18,-1,-1,-1]},"ai":{"jitter":8,"captureW":100,"finishW":94,"enterW":26,"releaseW":48,"safeW":12,"threatW":7},"objective":{"type":"capture","count":1},"tip":"Set up a capture near the corner."},
  {"name":"Late Sprint","setup":{"red":[40,-1,-1,-1],"blue":[35,-1,-1,-1]},"ai":{"jitter":8,"captureW":100,"finishW":96,"enterW":26,"releaseW":48,"safeW":12,"threatW":7},"objective":{"type":"win"},"tip":"Late sprint to the finish."},
  {"name":"Milestone III","setup":{"red":[0,13,-1,-1],"blue":[0,13,-1,-1]},"ai":{"jitter":8,"captureW":100,"finishW":96,"enterW":26,"releaseW":50,"safeW":12,"threatW":7},"objective":{"type":"win"},"tip":"Even mid-game. No gifts."},
  {"name":"Blue Duo","setup":{"red":[0,-1,-1,-1],"blue":[0,10,-1,-1]},"ai":{"jitter":8,"captureW":100,"finishW":96,"enterW":26,"releaseW":50,"safeW":12,"threatW":7},"objective":{"type":"win"},"tip":"Blue has two runners."},
  {"name":"Rescue Mission","setup":{"red":[52,-1,-1,-1],"blue":[40,-1,-1,-1]},"ai":{"jitter":7,"captureW":100,"finishW":98,"enterW":26,"releaseW":50,"safeW":12,"threatW":7},"objective":{"type":"home","count":1},"tip":"Get your lead pawn home."},
  {"name":"Crowded Track","setup":{"red":[0,13,26,-1],"blue":[0,13,26,-1]},"ai":{"jitter":7,"captureW":105,"finishW":96,"enterW":26,"releaseW":50,"safeW":13,"threatW":7},"objective":{"type":"win"},"tip":"Busy board. Watch for captures."},
  {"name":"Hunter II","setup":{"red":[18,-1,-1,-1],"blue":[14,-1,-1,-1]},"ai":{"jitter":7,"captureW":110,"finishW":96,"enterW":26,"releaseW":50,"safeW":13,"threatW":7},"objective":{"type":"capture","count":2},"tip":"Capture 2 pawns in one match."},
  {"name":"Back Foot","setup":{"red":[10,-1,-1,-1],"blue":[20,-1,-1,-1]},"ai":{"jitter":7,"captureW":105,"finishW":96,"enterW":26,"releaseW":50,"safeW":13,"threatW":8},"objective":{"type":"win"},"tip":"Blue is ahead. Turn it around."},
  {"name":"Stretch Run","setup":{"red":[50,45,-1,-1],"blue":[44,40,-1,-1]},"ai":{"jitter":7,"captureW":105,"finishW":100,"enterW":26,"releaseW":50,"safeW":13,"threatW":8},"objective":{"type":"win"},"tip":"Both sides near home."},
  {"name":"Triple Threat","setup":{"red":[0,10,20,-1],"blue":[0,5,-1,-1]},"ai":{"jitter":7,"captureW":105,"finishW":98,"enterW":26,"releaseW":52,"safeW":13,"threatW":8},"objective":{"type":"win"},"tip":"Three runners against two."},
  {"name":"Blue Fortress","setup":{"red":[0,0,-1,-1],"blue":[0,13,26,-1]},"ai":{"jitter":6,"captureW":110,"finishW":98,"enterW":28,"releaseW":52,"safeW":13,"threatW":8},"objective":{"type":"win"},"tip":"Blue has three pawns out."},
  {"name":"Precision Home","setup":{"red":[53,52,-1,-1],"blue":[48,46,-1,-1]},"ai":{"jitter":6,"captureW":105,"finishW":105,"enterW":28,"releaseW":52,"safeW":13,"threatW":8},"objective":{"type":"home","count":2},"tip":"Exact rolls matter now."},
  {"name":"Milestone IV","setup":{"red":[0,13,26,-1],"blue":[0,13,26,-1]},"ai":{"jitter":6,"captureW":110,"finishW":100,"enterW":28,"releaseW":52,"safeW":13,"threatW":8},"objective":{"type":"win"},"tip":"Full board. Full focus."},
  {"name":"Red Rally","setup":{"red":[-1,-1,-1,-1],"blue":[0,13,-1,-1]},"ai":{"jitter":6,"captureW":110,"finishW":100,"enterW":28,"releaseW":52,"safeW":13,"threatW":8},"objective":{"type":"win"},"tip":"Start from yard against two runners."},
  {"name":"Ambush","setup":{"red":[15,-1,-1,-1],"blue":[13,-1,-1,-1]},"ai":{"jitter":6,"captureW":115,"finishW":100,"enterW":28,"releaseW":52,"safeW":13,"threatW":8},"objective":{"type":"capture","count":1},"tip":"Line up the capture."},
  {"name":"Marathon","setup":{"red":[5,-1,-1,-1],"blue":[5,-1,-1,-1]},"ai":{"jitter":6,"captureW":110,"finishW":100,"enterW":28,"releaseW":54,"safeW":14,"threatW":8},"objective":{"type":"win"},"tip":"Long even race."},
  {"name":"Blue Lead","setup":{"red":[10,-1,-1,-1],"blue":[25,-1,-1,-1]},"ai":{"jitter":6,"captureW":110,"finishW":100,"enterW":28,"releaseW":54,"safeW":14,"threatW":8},"objective":{"type":"win"},"tip":"Blue has a big lead."},
  {"name":"Home Rush","setup":{"red":[46,48,-1,-1],"blue":[40,42,-1,-1]},"ai":{"jitter":5,"captureW":110,"finishW":105,"enterW":28,"releaseW":54,"safeW":14,"threatW":9},"objective":{"type":"home","count":2},"tip":"Race both pawns home."},
  {"name":"Three-Way","setup":{"red":[0,20,35,-1],"blue":[0,20,30,-1]},"ai":{"jitter":5,"captureW":115,"finishW":100,"enterW":28,"releaseW":54,"safeW":14,"threatW":9},"objective":{"type":"win"},"tip":"Three pawns each. Tight race."},
  {"name":"Sniper","setup":{"red":[30,-1,-1,-1],"blue":[28,-1,-1,-1]},"ai":{"jitter":5,"captureW":120,"finishW":100,"enterW":28,"releaseW":54,"safeW":14,"threatW":9},"objective":{"type":"capture","count":1},"tip":"One shot, one capture."},
  {"name":"Comeback","setup":{"red":[0,-1,-1,-1],"blue":[0,20,35,-1]},"ai":{"jitter":5,"captureW":115,"finishW":100,"enterW":30,"releaseW":55,"safeW":14,"threatW":9},"objective":{"type":"win"},"tip":"Big comeback needed."},
  {"name":"Endgame","setup":{"red":[51,53,-1,-1],"blue":[50,52,-1,-1]},"ai":{"jitter":5,"captureW":110,"finishW":110,"enterW":30,"releaseW":55,"safeW":14,"threatW":9},"objective":{"type":"win"},"tip":"Endgame precision."},
  {"name":"Milestone V","setup":{"red":[0,10,20,30],"blue":[0,10,20,30]},"ai":{"jitter":5,"captureW":115,"finishW":102,"enterW":30,"releaseW":55,"safeW":14,"threatW":9},"objective":{"type":"win"},"tip":"All four out. Mirror match."},
  {"name":"Blue Storm","setup":{"red":[0,0,-1,-1],"blue":[0,13,26,39]},"ai":{"jitter":5,"captureW":115,"finishW":102,"enterW":30,"releaseW":55,"safeW":14,"threatW":9},"objective":{"type":"win"},"tip":"Blue has all four out. Survive."},
  {"name":"Pincer","setup":{"red":[18,32,-1,-1],"blue":[24,-1,-1,-1]},"ai":{"jitter":5,"captureW":120,"finishW":102,"enterW":30,"releaseW":55,"safeW":14,"threatW":9},"objective":{"type":"capture","count":1},"tip":"Trap Blue between your pawns."},
  {"name":"Slow Burn","setup":{"red":[8,-1,-1,-1],"blue":[8,-1,-1,-1]},"ai":{"jitter":5,"captureW":115,"finishW":102,"enterW":30,"releaseW":55,"safeW":14,"threatW":9},"objective":{"type":"win"},"tip":"Even and tense."},
  {"name":"Home Guard","setup":{"red":[55,-1,-1,-1],"blue":[48,-1,-1,-1]},"ai":{"jitter":4,"captureW":115,"finishW":110,"enterW":30,"releaseW":55,"safeW":14,"threatW":10},"objective":{"type":"home","count":1},"tip":"One step from home."},
  {"name":"Double Trouble","setup":{"red":[0,26,-1,-1],"blue":[13,39,-1,-1]},"ai":{"jitter":4,"captureW":120,"finishW":102,"enterW":30,"releaseW":55,"safeW":15,"threatW":10},"objective":{"type":"win"},"tip":"Spread across the board."},
  {"name":"The Hunter","setup":{"red":[22,-1,-1,-1],"blue":[20,-1,-1,-1]},"ai":{"jitter":4,"captureW":125,"finishW":102,"enterW":30,"releaseW":55,"safeW":15,"threatW":10},"objective":{"type":"capture","count":2},"tip":"Hunt down two captures."},
  {"name":"Blue Sprint","setup":{"red":[35,-1,-1,-1],"blue":[45,-1,-1,-1]},"ai":{"jitter":4,"captureW":120,"finishW":104,"enterW":30,"releaseW":56,"safeW":15,"threatW":10},"objective":{"type":"win"},"tip":"Blue is sprinting home."},
  {"name":"Full House","setup":{"red":[0,13,26,39],"blue":[0,13,26,39]},"ai":{"jitter":4,"captureW":120,"finishW":104,"enterW":30,"releaseW":56,"safeW":15,"threatW":10},"objective":{"type":"win"},"tip":"All pawns out. Maximum chaos."},
  {"name":"Narrow Win","setup":{"red":[48,50,52,-1],"blue":[46,48,50,-1]},"ai":{"jitter":4,"captureW":115,"finishW":110,"enterW":30,"releaseW":56,"safeW":15,"threatW":10},"objective":{"type":"win"},"tip":"Three pawns each near home."},
  {"name":"Milestone VI","setup":{"red":[10,20,30,-1],"blue":[10,20,30,-1]},"ai":{"jitter":4,"captureW":120,"finishW":105,"enterW":30,"releaseW":56,"safeW":15,"threatW":10},"objective":{"type":"win"},"tip":"Even and hard."},
  {"name":"Yard Trap","setup":{"red":[-1,-1,-1,-1],"blue":[0,13,26,-1]},"ai":{"jitter":4,"captureW":120,"finishW":105,"enterW":32,"releaseW":56,"safeW":15,"threatW":10},"objective":{"type":"win"},"tip":"All in yard vs three runners."},
  {"name":"Counter Strike","setup":{"red":[5,15,-1,-1],"blue":[10,20,-1,-1]},"ai":{"jitter":4,"captureW":125,"finishW":105,"enterW":32,"releaseW":56,"safeW":15,"threatW":10},"objective":{"type":"capture","count":1},"tip":"Counter attack."},
  {"name":"Blue Home Run","setup":{"red":[30,-1,-1,-1],"blue":[50,-1,-1,-1]},"ai":{"jitter":3,"captureW":125,"finishW":108,"enterW":32,"releaseW":56,"safeW":15,"threatW":11},"objective":{"type":"win"},"tip":"Blue is almost home."},
  {"name":"Triple Home","setup":{"red":[50,52,54,-1],"blue":[45,47,49,-1]},"ai":{"jitter":3,"captureW":120,"finishW":112,"enterW":32,"releaseW":56,"safeW":15,"threatW":11},"objective":{"type":"home","count":3},"tip":"Bring 3 pawns home."},
  {"name":"Gauntlet","setup":{"red":[0,0,-1,-1],"blue":[0,10,20,30]},"ai":{"jitter":3,"captureW":125,"finishW":106,"enterW":32,"releaseW":58,"safeW":15,"threatW":11},"objective":{"type":"win"},"tip":"Blue controls the board."},
  {"name":"Sharp Turn","setup":{"red":[34,8,-1,-1],"blue":[30,12,-1,-1]},"ai":{"jitter":3,"captureW":125,"finishW":106,"enterW":32,"releaseW":58,"safeW":15,"threatW":11},"objective":{"type":"win"},"tip":"Tactical mid-game."},
  {"name":"Predator","setup":{"red":[40,-1,-1,-1],"blue":[38,-1,-1,-1]},"ai":{"jitter":3,"captureW":130,"finishW":106,"enterW":32,"releaseW":58,"safeW":16,"threatW":11},"objective":{"type":"capture","count":2},"tip":"Two captures required."},
  {"name":"Last Mile","setup":{"red":[52,53,54,-1],"blue":[50,51,52,-1]},"ai":{"jitter":3,"captureW":120,"finishW":115,"enterW":32,"releaseW":58,"safeW":16,"threatW":11},"objective":{"type":"win"},"tip":"Every roll counts."},
  {"name":"Blue Wall","setup":{"red":[5,-1,-1,-1],"blue":[0,8,13,21]},"ai":{"jitter":3,"captureW":130,"finishW":106,"enterW":32,"releaseW":58,"safeW":16,"threatW":11},"objective":{"type":"win"},"tip":"Break through Blue's wall."},
  {"name":"Milestone VII","setup":{"red":[15,25,35,45],"blue":[15,25,35,45]},"ai":{"jitter":3,"captureW":125,"finishW":108,"enterW":32,"releaseW":58,"safeW":16,"threatW":11},"objective":{"type":"win"},"tip":"Perfect mirror, hard AI."},
  {"name":"Desperate Start","setup":{"red":[-1,-1,-1,-1],"blue":[10,20,-1,-1]},"ai":{"jitter":3,"captureW":130,"finishW":108,"enterW":32,"releaseW":58,"safeW":16,"threatW":12},"objective":{"type":"win"},"tip":"From zero against a head start."},
  {"name":"Safe Haven","setup":{"red":[26,-1,-1,-1],"blue":[24,-1,-1,-1]},"ai":{"jitter":2,"captureW":130,"finishW":108,"enterW":32,"releaseW":58,"safeW":18,"threatW":12},"objective":{"type":"win"},"tip":"Use safe cells to survive."},
  {"name":"Two Homes","setup":{"red":[56,48,-1,-1],"blue":[50,44,-1,-1]},"ai":{"jitter":2,"captureW":125,"finishW":115,"enterW":32,"releaseW":58,"safeW":16,"threatW":12},"objective":{"type":"home","count":3},"tip":"One home already. Get two more."},
  {"name":"Chase Master","setup":{"red":[20,30,-1,-1],"blue":[28,38,-1,-1]},"ai":{"jitter":2,"captureW":130,"finishW":108,"enterW":34,"releaseW":60,"safeW":16,"threatW":12},"objective":{"type":"win"},"tip":"Blue is ahead on both lanes."},
  {"name":"Capture King","setup":{"red":[10,20,-1,-1],"blue":[8,18,-1,-1]},"ai":{"jitter":2,"captureW":140,"finishW":108,"enterW":34,"releaseW":60,"safeW":16,"threatW":12},"objective":{"type":"capture","count":2},"tip":"Capture 2 pawns."},
  {"name":"No Mercy","setup":{"red":[0,13,-1,-1],"blue":[0,13,26,39]},"ai":{"jitter":2,"captureW":135,"finishW":108,"enterW":34,"releaseW":60,"safeW":16,"threatW":12},"objective":{"type":"win"},"tip":"Four blue runners. No mercy."},
  {"name":"Endgame Crunch","setup":{"red":[50,51,52,-1],"blue":[49,50,51,-1]},"ai":{"jitter":2,"captureW":130,"finishW":118,"enterW":34,"releaseW":60,"safeW":16,"threatW":12},"objective":{"type":"win"},"tip":"Tight endgame."},
  {"name":"The Long Road","setup":{"red":[2,-1,-1,-1],"blue":[15,-1,-1,-1]},"ai":{"jitter":2,"captureW":135,"finishW":110,"enterW":34,"releaseW":60,"safeW":16,"threatW":12},"objective":{"type":"win"},"tip":"Big deficit, long road."},
  {"name":"Triple Threat II","setup":{"red":[0,26,39,-1],"blue":[13,26,39,-1]},"ai":{"jitter":2,"captureW":135,"finishW":110,"enterW":34,"releaseW":60,"safeW":16,"threatW":12},"objective":{"type":"win"},"tip":"Three on three, Blue positioned well."},
  {"name":"Milestone VIII","setup":{"red":[20,30,40,-1],"blue":[20,30,40,-1]},"ai":{"jitter":2,"captureW":135,"finishW":110,"enterW":34,"releaseW":60,"safeW":16,"threatW":12},"objective":{"type":"win"},"tip":"Hard mirror."},
  {"name":"Behind Enemy Lines","setup":{"red":[-1,-1,-1,-1],"blue":[0,13,26,-1]},"ai":{"jitter":2,"captureW":140,"finishW":110,"enterW":34,"releaseW":60,"safeW":16,"threatW":13},"objective":{"type":"win"},"tip":"Start behind. Stay calm."},
  {"name":"Home Siege","setup":{"red":[53,54,55,-1],"blue":[51,52,53,-1]},"ai":{"jitter":1,"captureW":135,"finishW":120,"enterW":34,"releaseW":60,"safeW":16,"threatW":13},"objective":{"type":"win"},"tip":"Final stretch siege."},
  {"name":"Capture Storm","setup":{"red":[12,24,-1,-1],"blue":[10,22,-1,-1]},"ai":{"jitter":1,"captureW":145,"finishW":110,"enterW":34,"releaseW":60,"safeW":16,"threatW":13},"objective":{"type":"capture","count":2},"tip":"Two captures under pressure."},
  {"name":"Blue Blitz","setup":{"red":[0,-1,-1,-1],"blue":[0,20,35,45]},"ai":{"jitter":1,"captureW":140,"finishW":112,"enterW":34,"releaseW":62,"safeW":16,"threatW":13},"objective":{"type":"win"},"tip":"Blue has four runners spread out."},
  {"name":"Near Finish","setup":{"red":[56,56,50,-1],"blue":[56,48,46,-1]},"ai":{"jitter":1,"captureW":135,"finishW":120,"enterW":34,"releaseW":62,"safeW":16,"threatW":13},"objective":{"type":"home","count":3},"tip":"Two home already. One more."},
  {"name":"Dead Heat","setup":{"red":[40,42,-1,-1],"blue":[40,42,-1,-1]},"ai":{"jitter":1,"captureW":140,"finishW":112,"enterW":34,"releaseW":62,"safeW":16,"threatW":13},"objective":{"type":"win"},"tip":"Dead heat near the end."},
  {"name":"The Trap","setup":{"red":[28,34,-1,-1],"blue":[30,32,-1,-1]},"ai":{"jitter":1,"captureW":145,"finishW":112,"enterW":34,"releaseW":62,"safeW":17,"threatW":13},"objective":{"type":"capture","count":1},"tip":"Spring the trap."},
  {"name":"Four Corners","setup":{"red":[0,13,26,39],"blue":[5,18,31,44]},"ai":{"jitter":1,"captureW":140,"finishW":112,"enterW":36,"releaseW":62,"safeW":17,"threatW":13},"objective":{"type":"win"},"tip":"Blue is slightly ahead everywhere."},
  {"name":"Last Stand","setup":{"red":[45,-1,-1,-1],"blue":[52,-1,-1,-1]},"ai":{"jitter":1,"captureW":145,"finishW":115,"enterW":36,"releaseW":62,"safeW":17,"threatW":13},"objective":{"type":"win"},"tip":"Blue is near home. Catch up."},
  {"name":"Milestone IX","setup":{"red":[10,20,30,40],"blue":[10,20,30,40]},"ai":{"jitter":1,"captureW":145,"finishW":112,"enterW":36,"releaseW":62,"safeW":17,"threatW":13},"objective":{"type":"win"},"tip":"Mirror match, expert AI."},
  {"name":"Grim Opening","setup":{"red":[-1,-1,-1,-1],"blue":[0,13,26,39]},"ai":{"jitter":1,"captureW":150,"finishW":115,"enterW":36,"releaseW":62,"safeW":17,"threatW":14},"objective":{"type":"win"},"tip":"Worst start. Best win."},
  {"name":"Pursuit","setup":{"red":[15,25,-1,-1],"blue":[25,35,-1,-1]},"ai":{"jitter":1,"captureW":150,"finishW":115,"enterW":36,"releaseW":62,"safeW":17,"threatW":14},"objective":{"type":"win"},"tip":"Chase them down."},
  {"name":"Endurance","setup":{"red":[0,10,20,-1],"blue":[0,15,30,-1]},"ai":{"jitter":1,"captureW":150,"finishW":115,"enterW":36,"releaseW":64,"safeW":17,"threatW":14},"objective":{"type":"win"},"tip":"Endurance race."},
  {"name":"Double Capture","setup":{"red":[18,28,-1,-1],"blue":[16,26,-1,-1]},"ai":{"jitter":0,"captureW":155,"finishW":115,"enterW":36,"releaseW":64,"safeW":17,"threatW":14},"objective":{"type":"capture","count":2},"tip":"Two captures, minimal luck margin."},
  {"name":"The Gauntlet II","setup":{"red":[5,-1,-1,-1],"blue":[0,13,26,39]},"ai":{"jitter":0,"captureW":155,"finishW":115,"enterW":36,"releaseW":64,"safeW":17,"threatW":14},"objective":{"type":"win"},"tip":"One pawn out vs four."},
  {"name":"Photo Finish","setup":{"red":[53,54,55,-1],"blue":[53,54,55,-1]},"ai":{"jitter":0,"captureW":150,"finishW":125,"enterW":36,"releaseW":64,"safeW":17,"threatW":14},"objective":{"type":"win"},"tip":"Photo finish."},
  {"name":"Almost There","setup":{"red":[56,56,52,-1],"blue":[56,50,48,-1]},"ai":{"jitter":0,"captureW":150,"finishW":125,"enterW":36,"releaseW":64,"safeW":18,"threatW":14},"objective":{"type":"win"},"tip":"Two home. Close it out."},
  {"name":"No Room","setup":{"red":[8,16,24,-1],"blue":[12,20,32,-1]},"ai":{"jitter":0,"captureW":155,"finishW":118,"enterW":36,"releaseW":64,"safeW":18,"threatW":14},"objective":{"type":"win"},"tip":"No room for mistakes."},
  {"name":"Grandmaster","setup":{"red":[0,13,26,39],"blue":[0,13,26,39]},"ai":{"jitter":0,"captureW":160,"finishW":120,"enterW":38,"releaseW":65,"safeW":18,"threatW":15},"objective":{"type":"win"},"tip":"Full board, perfect AI. Prove yourself."},
  {"name":"Final Crown","setup":{"red":[0,10,20,30],"blue":[0,13,26,39]},"ai":{"jitter":0,"captureW":165,"finishW":122,"enterW":38,"releaseW":65,"safeW":18,"threatW":15},"objective":{"type":"win"},"tip":"The final handcrafted challenge. Win the crown."},
];

function toObjective(raw: LegacyLevel["objective"]): LudoObjective {
  if (raw.type === "home" || raw.type === "capture") {
    return { type: raw.type, count: Math.max(1, Math.min(4, Math.round(raw.count ?? 1))) };
  }
  return { type: "win" };
}

function toLevel(entry: LegacyLevel): LudoLevelData {
  return {
    name: entry.name,
    setup: normalizeSetup(entry.setup),
    ai: normalizeAi(entry.ai),
    objective: toObjective(entry.objective),
    tip: entry.tip,
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

/**
 * Deterministic endless scenario, ported 1:1 from generateEndlessLevel() in
 * Gaming/ludo.js. Same seed and same RNG call order, so 101+ matches legacy.
 */
export function generateEndlessLevel(index: number): LevelEnvelope<LudoLevelData> {
  const n = Math.max(101, Math.floor(index));
  const rng = mulberry32(((n * 2654435761) ^ 0x9e3779b9) >>> 0);
  const tier = n - CAMPAIGN_LEVELS;
  const pick = <T>(items: readonly T[]): T =>
    items[Math.floor(rng() * items.length)] ?? (items[0] as T);

  const namesA = [
    "Endless Run",
    "Endless Duel",
    "Endless Chase",
    "Endless March",
    "Endless Siege",
    "Endless Sprint",
    "Endless Crown",
  ];
  const namesB = [
    "Amber",
    "Bronze",
    "Crimson",
    "Dusk",
    "Ember",
    "Frost",
    "Gale",
    "Haze",
    "Iron",
    "Jade",
    "Nova",
    "Onyx",
    "Pulse",
    "Quartz",
    "Storm",
    "Violet",
  ];
  const name = `${pick(namesA)} ${pick(namesB)} ${n}`;

  const jitter = Math.max(0, 2 - Math.floor(tier / 40) - (rng() < 0.2 ? 1 : 0));
  const captureW = Math.min(180, 140 + Math.floor(tier / 6) + Math.floor(rng() * 10));
  const finishW = Math.min(140, 110 + Math.floor(tier / 8) + Math.floor(rng() * 8));
  const enterW = Math.min(50, 34 + Math.floor(tier / 20));
  const releaseW = Math.min(80, 58 + Math.floor(tier / 15));
  const safeW = Math.min(24, 16 + Math.floor(tier / 30));
  const threatW = Math.min(20, 12 + Math.floor(tier / 18));

  const scenario = Math.floor(rng() * 6);
  let red: number[] = [-1, -1, -1, -1];
  let blue: number[] = [-1, -1, -1, -1];
  const spot = (): number => {
    const roll = rng();
    if (roll < 0.18) return -1;
    if (roll < 0.3) return 0;
    return Math.min(50, Math.floor(rng() * 46));
  };

  if (scenario === 0) {
    const shared = [
      spot(),
      spot(),
      Math.floor(rng() * 3) - 1 < 0 ? -1 : spot(),
      -1,
    ];
    red = shared.slice();
    blue = shared.slice();
  } else if (scenario === 1) {
    red = [spot(), rng() < 0.5 ? -1 : spot(), -1, -1];
    blue = [
      Math.min(50, spot() + 8 + Math.floor(rng() * 10)),
      rng() < 0.5 ? -1 : spot(),
      -1,
      -1,
    ];
  } else if (scenario === 2) {
    red = [Math.min(50, spot() + 6 + Math.floor(rng() * 8)), rng() < 0.5 ? -1 : spot(), -1, -1];
    blue = [spot(), -1, -1, -1];
  } else if (scenario === 3) {
    red = [spot(), spot(), rng() < 0.6 ? spot() : -1, -1];
    blue = [spot(), spot(), rng() < 0.6 ? spot() : -1, -1];
  } else if (scenario === 4) {
    red = [40 + Math.floor(rng() * 12), rng() < 0.5 ? 30 + Math.floor(rng() * 15) : -1, -1, -1];
    blue = [38 + Math.floor(rng() * 12), rng() < 0.5 ? 28 + Math.floor(rng() * 15) : -1, -1, -1];
  } else {
    red = [spot(), rng() < 0.4 ? spot() : -1, -1, -1];
    blue = [spot(), spot(), rng() < 0.5 ? spot() : -1, rng() < 0.2 ? spot() : -1];
  }

  let objective: LudoObjective = { type: "win" };
  const roll = rng();
  if (roll < 0.12) {
    objective = { type: "capture", count: 1 + (rng() < 0.35 ? 1 : 0) };
  } else if (roll < 0.22) {
    objective = { type: "home", count: 1 + Math.floor(rng() * 2) };
  }
  if (objective.type === "home") {
    const redHome = red.filter((position) => position === 56).length;
    objective = { type: "home", count: Math.max(1, Math.min(4 - redHome, objective.count)) };
  }

  return {
    id: `ludo-${n}`,
    index: n,
    difficulty: 10,
    data: {
      name,
      setup: normalizeSetup({ red, blue }),
      ai: normalizeAi({ jitter, captureW, finishW, enterW, releaseW, safeW, threatW }),
      objective: normalizeObjective(objective),
      tip: `Endless scenario ${n} \u2014 seeded match vs AI.`,
      endless: true,
    },
  };
}

export const ludoCampaign: LevelCampaign<LudoLevelData> = {
  gameId: "ludo",
  levels: staticLevels("ludo", LEGACY_LEVELS.map(toLevel), { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

export function levelConfig(index: number): LudoLevelData {
  return getLevel(ludoCampaign, index).data;
}

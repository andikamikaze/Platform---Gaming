/*
 * Campaign data for Sorry. Levels 1-100 are the handcrafted table ported
 * verbatim from Gaming/sorry.js; 101+ is the legacy deterministic endless
 * generator (seeded mulberry32, never Math.random).
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import {
  type Seat,
  type SorryAiConfig,
  type SorryCard,
  mulberry32,
  normalizeAi,
  normalizeStarts,
  reachable,
} from "./logic";

export const CAMPAIGN_LEVELS = 100;

export interface SorryLevelData {
  name: string;
  scenario: string;
  starts: [number[], number[]];
  deck: SorryCard[];
  first: Seat;
  ai: SorryAiConfig;
  objective: "race_home";
  seed: number;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  name: string;
  scenario: string;
  starts: number[][];
  deck: string;
  first: number;
  ai: { skill: number; jitter: number };
  objective: string;
}

/* Deck recipes ported from SORRY_DECK_RECIPES in Gaming/sorry.js. */
const DECK_RECIPES: Record<string, SorryCard[]> = {
  starter: [{"t":"n","v":1},{"t":"n","v":1},{"t":"n","v":2},{"t":"n","v":2},{"t":"n","v":3},{"t":"n","v":3},{"t":"n","v":4},{"t":"swipe"},{"t":"sorry"},{"t":"split"},{"t":"n","v":1}],
  balanced: [{"t":"n","v":1},{"t":"n","v":1},{"t":"n","v":2},{"t":"n","v":2},{"t":"n","v":3},{"t":"n","v":3},{"t":"n","v":4},{"t":"n","v":4},{"t":"swipe"},{"t":"sorry"},{"t":"split"},{"t":"n","v":2}],
  moveHeavy: [{"t":"n","v":1},{"t":"n","v":2},{"t":"n","v":2},{"t":"n","v":3},{"t":"n","v":3},{"t":"n","v":4},{"t":"n","v":4},{"t":"n","v":4},{"t":"split"},{"t":"n","v":1},{"t":"n","v":3},{"t":"swipe"}],
  tactical: [{"t":"n","v":1},{"t":"n","v":1},{"t":"n","v":2},{"t":"n","v":3},{"t":"n","v":4},{"t":"swipe"},{"t":"swipe"},{"t":"sorry"},{"t":"split"},{"t":"n","v":2},{"t":"n","v":3},{"t":"split"}],
  swipey: [{"t":"n","v":1},{"t":"n","v":2},{"t":"n","v":3},{"t":"n","v":4},{"t":"swipe"},{"t":"swipe"},{"t":"swipe"},{"t":"n","v":2},{"t":"n","v":3},{"t":"split"},{"t":"sorry"},{"t":"n","v":1}],
  sorryHeavy: [{"t":"n","v":1},{"t":"n","v":2},{"t":"n","v":3},{"t":"n","v":4},{"t":"sorry"},{"t":"sorry"},{"t":"swipe"},{"t":"n","v":2},{"t":"n","v":3},{"t":"split"},{"t":"n","v":1},{"t":"sorry"}],
  splitty: [{"t":"n","v":1},{"t":"n","v":2},{"t":"n","v":3},{"t":"n","v":4},{"t":"split"},{"t":"split"},{"t":"split"},{"t":"n","v":2},{"t":"n","v":3},{"t":"swipe"},{"t":"sorry"},{"t":"n","v":1}],
  chaos: [{"t":"n","v":1},{"t":"n","v":2},{"t":"n","v":3},{"t":"n","v":4},{"t":"swipe"},{"t":"swipe"},{"t":"sorry"},{"t":"sorry"},{"t":"split"},{"t":"split"},{"t":"n","v":2},{"t":"n","v":4}],
  master: [{"t":"n","v":1},{"t":"n","v":2},{"t":"n","v":2},{"t":"n","v":3},{"t":"n","v":3},{"t":"n","v":4},{"t":"swipe"},{"t":"swipe"},{"t":"sorry"},{"t":"sorry"},{"t":"split"},{"t":"split"},{"t":"n","v":1},{"t":"n","v":4}],
};

/* Ported verbatim from the SORRY_LEVELS table in Gaming/sorry.js. */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  {"id":1,"name":"Opening Bell","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"starter","first":0,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":2,"name":"First Draw","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"starter","first":1,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":3,"name":"Home Stretch","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"starter","first":0,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":4,"name":"Early Bird","scenario":"headstart","starts":[[0,0,-1],[0,0,-1]],"deck":"starter","first":1,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":5,"name":"Clean Slate","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":6,"name":"Jump Start","scenario":"headstart","starts":[[0,0,-1],[0,0,-1]],"deck":"starter","first":1,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":7,"name":"Simple Race","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":8,"name":"Front Runner","scenario":"headstart","starts":[[0,0,-1],[-1,-1,-1]],"deck":"starter","first":1,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":9,"name":"Easy Does It","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":10,"name":"One Step In","scenario":"headstart","starts":[[0,0,0],[-1,-1,-1]],"deck":"balanced","first":1,"ai":{"skill":0.1,"jitter":5},"objective":"race_home"},
  {"id":11,"name":"Opening Bell","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"starter","first":1,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":12,"name":"Head Start","scenario":"headstart","starts":[[0,-1,-1],[0,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":13,"name":"Home Stretch","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"starter","first":1,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":14,"name":"Early Bird","scenario":"headstart","starts":[[0,0,-1],[0,0,-1]],"deck":"balanced","first":0,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":15,"name":"Middle Game","scenario":"midfield","starts":[[14,-1,-1],[12,-1,-1]],"deck":"starter","first":1,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":16,"name":"Warm Up","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"moveHeavy","first":0,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":17,"name":"Lead Off","scenario":"headstart","starts":[[0,-1,-1],[0,-1,-1]],"deck":"balanced","first":1,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":18,"name":"Field Trip","scenario":"midfield","starts":[[20,6,-1],[18,4,-1]],"deck":"starter","first":0,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":19,"name":"Open Road","scenario":"headstart","starts":[[0,0,-1],[-1,-1,-1]],"deck":"moveHeavy","first":1,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":20,"name":"Level Ground","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.18,"jitter":4},"objective":"race_home"},
  {"id":21,"name":"Quick Foot","scenario":"headstart","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":22,"name":"First Draw","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"starter","first":1,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":23,"name":"Center Push","scenario":"midfield","starts":[[10,-1,-1],[12,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":24,"name":"Early Bird","scenario":"headstart","starts":[[0,0,-1],[0,0,-1]],"deck":"moveHeavy","first":1,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":25,"name":"Clean Slate","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":26,"name":"On Track","scenario":"midfield","starts":[[16,4,-1],[18,6,-1]],"deck":"starter","first":1,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":27,"name":"Lead Off","scenario":"headstart","starts":[[0,-1,-1],[0,-1,-1]],"deck":"tactical","first":0,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":28,"name":"Far Flung","scenario":"scatter","starts":[[12,22,32],[10,20,30]],"deck":"balanced","first":1,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":29,"name":"Mid March","scenario":"midfield","starts":[[22,8,-1],[24,10,-1]],"deck":"moveHeavy","first":0,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":30,"name":"One Step In","scenario":"headstart","starts":[[0,0,0],[-1,-1,-1]],"deck":"tactical","first":1,"ai":{"skill":0.28,"jitter":3.5},"objective":"race_home"},
  {"id":31,"name":"Midway","scenario":"midfield","starts":[[6,-1,-1],[6,-1,-1]],"deck":"moveHeavy","first":1,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":32,"name":"Head Start","scenario":"headstart","starts":[[0,-1,-1],[0,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":33,"name":"Three Roads","scenario":"scatter","starts":[[8,22,-1],[10,24,-1]],"deck":"tactical","first":1,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":34,"name":"Halfway There","scenario":"midfield","starts":[[12,0,-1],[12,0,-1]],"deck":"moveHeavy","first":0,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":35,"name":"Clean Slate","scenario":"classic","starts":[[-1,-1,-1],[-1,-1,-1]],"deck":"balanced","first":1,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":36,"name":"All Over","scenario":"scatter","starts":[[5,18,28],[7,20,30]],"deck":"moveHeavy","first":0,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":37,"name":"Bridge Run","scenario":"midfield","starts":[[18,0,-1],[18,0,-1]],"deck":"tactical","first":1,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":38,"name":"Front Runner","scenario":"headstart","starts":[[0,0,-1],[-1,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":39,"name":"Spread Out","scenario":"scatter","starts":[[0,14,28],[2,16,30]],"deck":"swipey","first":1,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":40,"name":"Lane Split","scenario":"midfield","starts":[[24,10,0],[24,10,0]],"deck":"tactical","first":0,"ai":{"skill":0.38,"jitter":3},"objective":"race_home"},
  {"id":41,"name":"Scatter Shot","scenario":"scatter","starts":[[4,18,-1],[4,18,-1]],"deck":"tactical","first":0,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":42,"name":"Crossroads","scenario":"midfield","starts":[[8,-1,-1],[6,-1,-1]],"deck":"moveHeavy","first":1,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":43,"name":"Step Ahead","scenario":"headstart","starts":[[0,-1,-1],[0,-1,-1]],"deck":"balanced","first":0,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":44,"name":"Split Field","scenario":"scatter","starts":[[10,24,-1],[10,24,-1]],"deck":"tactical","first":1,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":45,"name":"Near Finish","scenario":"sprint","starts":[[34,22,10],[32,20,8]],"deck":"moveHeavy","first":0,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":46,"name":"On Track","scenario":"midfield","starts":[[16,4,-1],[18,6,-1]],"deck":"swipey","first":1,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":47,"name":"Triangle","scenario":"scatter","starts":[[8,20,26],[8,20,26]],"deck":"tactical","first":0,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":48,"name":"Hot Pursuit","scenario":"sprint","starts":[[34,20,8],[32,18,6]],"deck":"moveHeavy","first":1,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":49,"name":"Spread Out","scenario":"scatter","starts":[[0,14,28],[2,16,30]],"deck":"sorryHeavy","first":0,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":50,"name":"Lane Split","scenario":"midfield","starts":[[24,10,0],[24,10,0]],"deck":"splitty","first":1,"ai":{"skill":0.48,"jitter":2.5},"objective":"race_home"},
  {"id":51,"name":"Final Push","scenario":"sprint","starts":[[28,16,4],[28,16,4]],"deck":"moveHeavy","first":1,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":52,"name":"Wide Spread","scenario":"scatter","starts":[[6,20,-1],[4,18,-1]],"deck":"tactical","first":0,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":53,"name":"Center Push","scenario":"midfield","starts":[[10,-1,-1],[12,-1,-1]],"deck":"swipey","first":1,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":54,"name":"Last Mile","scenario":"sprint","starts":[[30,16,0],[30,16,0]],"deck":"splitty","first":0,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":55,"name":"Open Board","scenario":"scatter","starts":[[2,16,30],[0,14,28]],"deck":"sorryHeavy","first":1,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":56,"name":"On Track","scenario":"midfield","starts":[[16,4,-1],[18,6,-1]],"deck":"tactical","first":0,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":57,"name":"Closing In","scenario":"sprint","starts":[[36,26,14],[36,26,14]],"deck":"moveHeavy","first":1,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":58,"name":"Far Flung","scenario":"scatter","starts":[[12,22,32],[10,20,30]],"deck":"chaos","first":0,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":59,"name":"Finish Line","scenario":"sprint","starts":[[38,28,16],[39,30,18]],"deck":"splitty","first":1,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":60,"name":"Big Map","scenario":"scatter","starts":[[6,18,34],[6,18,34]],"deck":"tactical","first":0,"ai":{"skill":0.58,"jitter":2},"objective":"race_home"},
  {"id":61,"name":"Scatter Shot","scenario":"scatter","starts":[[4,18,-1],[4,18,-1]],"deck":"swipey","first":0,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":62,"name":"Home Run","scenario":"sprint","starts":[[30,18,6],[28,16,4]],"deck":"splitty","first":1,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":63,"name":"Three Roads","scenario":"scatter","starts":[[8,22,-1],[10,24,-1]],"deck":"sorryHeavy","first":0,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":64,"name":"Last Mile","scenario":"sprint","starts":[[30,16,0],[30,16,0]],"deck":"chaos","first":1,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":65,"name":"Middle Game","scenario":"midfield","starts":[[14,-1,-1],[12,-1,-1]],"deck":"tactical","first":0,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":66,"name":"Dash Home","scenario":"sprint","starts":[[32,24,12],[34,26,14]],"deck":"swipey","first":1,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":67,"name":"Triangle","scenario":"scatter","starts":[[8,20,26],[8,20,26]],"deck":"splitty","first":0,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":68,"name":"Hot Pursuit","scenario":"sprint","starts":[[34,20,8],[32,18,6]],"deck":"sorryHeavy","first":1,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":69,"name":"Spread Out","scenario":"scatter","starts":[[0,14,28],[2,16,30]],"deck":"chaos","first":0,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":70,"name":"Endgame","scenario":"sprint","starts":[[36,24,12],[36,24,12]],"deck":"master","first":1,"ai":{"skill":0.68,"jitter":1.5},"objective":"race_home"},
  {"id":71,"name":"Final Push","scenario":"sprint","starts":[[28,16,4],[28,16,4]],"deck":"splitty","first":1,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":72,"name":"Wide Spread","scenario":"scatter","starts":[[6,20,-1],[4,18,-1]],"deck":"sorryHeavy","first":0,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":73,"name":"Sprint","scenario":"sprint","starts":[[32,20,8],[34,22,10]],"deck":"chaos","first":1,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":74,"name":"Split Field","scenario":"scatter","starts":[[10,24,-1],[10,24,-1]],"deck":"swipey","first":0,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":75,"name":"Near Finish","scenario":"sprint","starts":[[34,22,10],[32,20,8]],"deck":"master","first":1,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":76,"name":"Dash Home","scenario":"sprint","starts":[[32,24,12],[34,26,14]],"deck":"chaos","first":0,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":77,"name":"Triangle","scenario":"scatter","starts":[[8,20,26],[8,20,26]],"deck":"sorryHeavy","first":1,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":78,"name":"Hot Pursuit","scenario":"sprint","starts":[[34,20,8],[32,18,6]],"deck":"splitty","first":0,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":79,"name":"Finish Line","scenario":"sprint","starts":[[38,28,16],[39,30,18]],"deck":"master","first":1,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":80,"name":"Big Map","scenario":"scatter","starts":[[6,18,34],[6,18,34]],"deck":"chaos","first":0,"ai":{"skill":0.78,"jitter":1.1},"objective":"race_home"},
  {"id":81,"name":"Final Push","scenario":"sprint","starts":[[28,16,4],[28,16,4]],"deck":"chaos","first":0,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":82,"name":"Home Run","scenario":"sprint","starts":[[30,18,6],[28,16,4]],"deck":"master","first":1,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":83,"name":"Three Roads","scenario":"scatter","starts":[[8,22,-1],[10,24,-1]],"deck":"swipey","first":0,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":84,"name":"Last Mile","scenario":"sprint","starts":[[30,16,0],[30,16,0]],"deck":"sorryHeavy","first":1,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":85,"name":"Near Finish","scenario":"sprint","starts":[[34,22,10],[32,20,8]],"deck":"master","first":0,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":86,"name":"All Over","scenario":"scatter","starts":[[5,18,28],[7,20,30]],"deck":"splitty","first":1,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":87,"name":"Closing In","scenario":"sprint","starts":[[36,26,14],[36,26,14]],"deck":"chaos","first":0,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":88,"name":"Hot Pursuit","scenario":"sprint","starts":[[34,20,8],[32,18,6]],"deck":"master","first":1,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":89,"name":"Finish Line","scenario":"sprint","starts":[[38,28,16],[39,30,18]],"deck":"sorryHeavy","first":0,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":90,"name":"Endgame","scenario":"sprint","starts":[[36,24,12],[36,24,12]],"deck":"master","first":1,"ai":{"skill":0.88,"jitter":0.7},"objective":"race_home"},
  {"id":91,"name":"Final Push","scenario":"sprint","starts":[[28,16,4],[28,16,4]],"deck":"master","first":1,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
  {"id":92,"name":"Wide Spread","scenario":"scatter","starts":[[6,20,-1],[4,18,-1]],"deck":"chaos","first":0,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
  {"id":93,"name":"Sprint","scenario":"sprint","starts":[[32,20,8],[34,22,10]],"deck":"master","first":1,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
  {"id":94,"name":"Last Mile","scenario":"sprint","starts":[[30,16,0],[30,16,0]],"deck":"sorryHeavy","first":0,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
  {"id":95,"name":"Near Finish","scenario":"sprint","starts":[[34,22,10],[32,20,8]],"deck":"splitty","first":1,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
  {"id":96,"name":"Dash Home","scenario":"sprint","starts":[[32,24,12],[34,26,14]],"deck":"master","first":0,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
  {"id":97,"name":"Closing In","scenario":"sprint","starts":[[36,26,14],[36,26,14]],"deck":"chaos","first":1,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
  {"id":98,"name":"Hot Pursuit","scenario":"sprint","starts":[[34,20,8],[32,18,6]],"deck":"master","first":0,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
  {"id":99,"name":"Finish Line","scenario":"sprint","starts":[[38,28,16],[39,30,18]],"deck":"master","first":1,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
  {"id":100,"name":"Endgame","scenario":"sprint","starts":[[36,24,12],[36,24,12]],"deck":"master","first":0,"ai":{"skill":0.96,"jitter":0.3},"objective":"race_home"},
];

/** Resolves a recipe name to a fresh deck copy (unknown names fall back). */
export function resolveDeck(recipe: string): SorryCard[] {
  const base = DECK_RECIPES[recipe] ?? DECK_RECIPES.balanced ?? [];
  return base.map((card) => ({ ...card }));
}

/**
 * Legacy buildLevelFromDef() fairness guard: keep adding a Move 1 card until
 * every starting pawn can reach home with the step values the deck offers.
 */
export function ensureSolvableDeck(starts: readonly number[][], deck: readonly SorryCard[]): SorryCard[] {
  const cards = deck.map((card) => ({ ...card }));
  let guard = 0;
  while (guard < 8) {
    guard += 1;
    const steps = new Set<number>();
    for (const card of cards) {
      if (card.t === "n") steps.add(card.v);
      else if (card.t === "split") {
        steps.add(1);
        steps.add(2);
        steps.add(3);
      }
    }
    const list = [...steps].sort((a, b) => a - b);
    if (starts.every((arr) => arr.every((progress) => reachable(progress, list)))) break;
    cards.push({ t: "n", v: 1 });
  }
  return cards;
}

function buildLevel(entry: LegacyLevel): SorryLevelData {
  const starts = normalizeStarts(entry.starts);
  return {
    name: entry.name || `Level ${entry.id}`,
    scenario: entry.scenario,
    starts,
    deck: ensureSolvableDeck(starts, resolveDeck(entry.deck)),
    first: entry.first === 1 ? 1 : 0,
    ai: normalizeAi(entry.ai),
    objective: "race_home",
    seed: entry.id,
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, Math.max(1, 1 + Math.floor((index - 1) / 10)));
}

/**
 * Deterministic endless scenario, ported 1:1 from generateEndlessLevel() in
 * Gaming/sorry.js: same seed, same mulberry32 and same RNG call order.
 */
export function generateEndlessLevel(index: number): LevelEnvelope<SorryLevelData> {
  const levelNum = Math.max(101, Math.floor(index));
  const seed = (levelNum * 2654435761) >>> 0;
  const rnd = mulberry32(seed ^ 0xa5c3);
  const ri = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
  const scenarios = ["classic", "headstart", "midfield", "scatter", "sprint"] as const;
  const scenario = scenarios[Math.floor(rnd() * scenarios.length)] ?? "classic";

  let rel: number[];
  if (scenario === "classic") rel = [-1, -1, -1];
  else if (scenario === "headstart") rel = [0, -1, -1];
  else if (scenario === "midfield") rel = [ri(6, 24), ri(-1, 10), -1];
  else if (scenario === "scatter") rel = [ri(0, 12), ri(16, 30), -1];
  else rel = [ri(28, 38), ri(16, 28), ri(0, 14)];
  rel = rel.map((value) => (value < -1 ? -1 : value > 39 ? 39 : value));

  const starts: [number[], number[]] = [rel.slice(), rel.slice().sort(() => rnd() - 0.5)];

  const deck: SorryCard[] = [];
  for (const value of [1, 2, 3, 4]) {
    deck.push({ t: "n", v: value });
    deck.push({ t: "n", v: value });
  }
  for (const type of ["swipe", "sorry", "split"] as const) {
    deck.push({ t: type });
    if (rnd() < 0.5) deck.push({ t: type });
  }
  const pool: SorryCard[] = [
    { t: "n", v: 1 },
    { t: "n", v: 2 },
    { t: "n", v: 3 },
    { t: "n", v: 4 },
    { t: "swipe" },
    { t: "sorry" },
    { t: "split" },
  ];
  const extra = Math.floor(rnd() * 6);
  for (let count = 0; count < extra; count += 1) {
    deck.push(pool[Math.floor(rnd() * pool.length)] ?? { t: "n", v: 1 });
  }
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rnd() * (i + 1));
    const a = deck[i];
    const b = deck[j];
    if (a === undefined || b === undefined) continue;
    deck[i] = b;
    deck[j] = a;
  }

  const finalDeck = ensureSolvableDeck(starts, deck);
  const first: Seat = rnd() < 0.5 ? 0 : 1;
  const tier = Math.min(1, (levelNum - 101) / 80);

  return {
    id: `sorry-${levelNum}`,
    index: levelNum,
    difficulty: 10,
    data: {
      name: `Endless ${levelNum - CAMPAIGN_LEVELS}`,
      scenario,
      starts,
      deck: finalDeck,
      first,
      ai: {
        skill: Math.min(0.99, 0.72 + tier * 0.27),
        jitter: Math.max(0.15, 1.2 - tier),
      },
      objective: "race_home",
      seed,
      endless: true,
    },
  };
}

export const sorryCampaign: LevelCampaign<SorryLevelData> = {
  gameId: "sorry",
  levels: staticLevels("sorry", LEGACY_LEVELS.map(buildLevel), { difficulty: difficultyFor }),
  generate: generateEndlessLevel,
};

export function levelConfig(index: number): SorryLevelData {
  return getLevel(sorryCampaign, index).data;
}

export function levelLabel(index: number): string {
  return index > CAMPAIGN_LEVELS ? `${index}+` : `${index}/${CAMPAIGN_LEVELS}`;
}

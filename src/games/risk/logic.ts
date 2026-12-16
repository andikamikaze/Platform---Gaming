/*
 * Pure Risk rules and classic world-map data: 42 territories, continents,
 * adjacency (including sea links), reinforcement math, territory cards and
 * dice-battle resolution. No Phaser, no DOM.
 */

export type RandomFn = () => number;

export function mulberry32(seed: number): RandomFn {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: RandomFn): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i] as T;
    copy[i] = copy[j] as T;
    copy[j] = tmp;
  }
  return copy;
}

/* ---------------------------------- map ----------------------------------- */

export type Continent = "north-america" | "south-america" | "europe" | "africa" | "asia" | "oceania";

export const CONTINENT_BONUS: Record<Continent, number> = {
  "north-america": 5,
  "south-america": 2,
  europe: 5,
  africa: 3,
  asia: 7,
  oceania: 2,
};

export interface Territory {
  id: string;
  name: string;
  continent: Continent;
  /** Map-space position, roughly 0-100 by 0-70. */
  x: number;
  y: number;
  adjacent: readonly string[];
}

export const TERRITORIES: readonly Territory[] = [
  // North America
  { id: "alaska", name: "Alaska", continent: "north-america", x: 4, y: 12, adjacent: ["alberta", "kamchatka"] },
  { id: "alberta", name: "Alberta", continent: "north-america", x: 12, y: 14, adjacent: ["alaska", "ontario", "western-united-states"] },
  { id: "ontario", name: "Ontario", continent: "north-america", x: 21, y: 13, adjacent: ["alberta", "quebec", "eastern-united-states", "western-united-states"] },
  { id: "quebec", name: "Quebec", continent: "north-america", x: 29, y: 14, adjacent: ["ontario", "eastern-united-states", "greenland"] },
  { id: "greenland", name: "Greenland", continent: "north-america", x: 34, y: 7, adjacent: ["quebec", "iceland"] },
  { id: "western-united-states", name: "Western US", continent: "north-america", x: 17, y: 22, adjacent: ["alberta", "ontario", "eastern-united-states", "central-america", "mexico"] },
  { id: "eastern-united-states", name: "Eastern US", continent: "north-america", x: 26, y: 24, adjacent: ["quebec", "ontario", "western-united-states", "central-america", "venezuela"] },
  { id: "central-america", name: "Central America", continent: "north-america", x: 21, y: 32, adjacent: ["mexico", "eastern-united-states", "venezuela", "western-united-states"] },
  { id: "mexico", name: "Mexico", continent: "north-america", x: 18, y: 27, adjacent: ["western-united-states", "central-america"] },
  // South America
  { id: "venezuela", name: "Venezuela", continent: "south-america", x: 27, y: 38, adjacent: ["central-america", "brazil", "peru", "eastern-united-states"] },
  { id: "peru", name: "Peru", continent: "south-america", x: 29, y: 46, adjacent: ["venezuela", "brazil", "argentina"] },
  { id: "brazil", name: "Brazil", continent: "south-america", x: 34, y: 47, adjacent: ["venezuela", "peru", "argentina", "north-africa"] },
  { id: "argentina", name: "Argentina", continent: "south-america", x: 30, y: 56, adjacent: ["peru", "brazil"] },
  // Europe
  { id: "iceland", name: "Iceland", continent: "europe", x: 42, y: 10, adjacent: ["greenland", "great-britain", "scandinavia"] },
  { id: "great-britain", name: "Great Britain", continent: "europe", x: 46, y: 17, adjacent: ["iceland", "northern-europe", "western-europe", "scandinavia"] },
  { id: "scandinavia", name: "Scandinavia", continent: "europe", x: 50, y: 12, adjacent: ["iceland", "northern-europe", "ukraine", "great-britain"] },
  { id: "northern-europe", name: "N Europe", continent: "europe", x: 50, y: 20, adjacent: ["great-britain", "western-europe", "southern-europe", "ukraine", "scandinavia"] },
  { id: "western-europe", name: "W Europe", continent: "europe", x: 47, y: 25, adjacent: ["great-britain", "northern-europe", "southern-europe", "north-africa"] },
  { id: "southern-europe", name: "S Europe", continent: "europe", x: 52, y: 27, adjacent: ["western-europe", "northern-europe", "ukraine", "egypt", "middle-east", "north-africa"] },
  { id: "ukraine", name: "Ukraine", continent: "europe", x: 55, y: 20, adjacent: ["scandinavia", "northern-europe", "southern-europe", "ural", "afghanistan", "middle-east"] },
  // Africa
  { id: "egypt", name: "Egypt", continent: "africa", x: 55, y: 34, adjacent: ["southern-europe", "middle-east", "north-africa", "east-africa"] },
  { id: "north-africa", name: "N Africa", continent: "africa", x: 50, y: 40, adjacent: ["brazil", "egypt", "east-africa", "congo", "western-europe", "southern-europe"] },
  { id: "east-africa", name: "E Africa", continent: "africa", x: 58, y: 45, adjacent: ["egypt", "north-africa", "congo", "south-africa", "madagascar", "middle-east"] },
  { id: "congo", name: "Congo", continent: "africa", x: 54, y: 49, adjacent: ["north-africa", "east-africa", "south-africa"] },
  { id: "south-africa", name: "S Africa", continent: "africa", x: 57, y: 57, adjacent: ["congo", "east-africa", "madagascar"] },
  { id: "madagascar", name: "Madagascar", continent: "africa", x: 63, y: 54, adjacent: ["east-africa", "south-africa"] },
  // Asia
  { id: "middle-east", name: "Middle East", continent: "asia", x: 60, y: 31, adjacent: ["egypt", "east-africa", "southern-europe", "ukraine", "afghanistan", "india"] },
  { id: "afghanistan", name: "Afghanistan", continent: "asia", x: 64, y: 24, adjacent: ["ukraine", "ural", "china", "india", "middle-east"] },
  { id: "india", name: "India", continent: "asia", x: 66, y: 34, adjacent: ["afghanistan", "china", "southeast-asia", "middle-east"] },
  { id: "southeast-asia", name: "SE Asia", continent: "asia", x: 73, y: 39, adjacent: ["india", "china", "indonesia"] },
  { id: "china", name: "China", continent: "asia", x: 73, y: 27, adjacent: ["afghanistan", "india", "southeast-asia", "mongolia", "siberia", "ural"] },
  { id: "ural", name: "Ural", continent: "asia", x: 62, y: 18, adjacent: ["ukraine", "afghanistan", "china", "siberia"] },
  { id: "siberia", name: "Siberia", continent: "asia", x: 68, y: 12, adjacent: ["ural", "china", "yakutsk", "irkutsk", "mongolia"] },
  { id: "irkutsk", name: "Irkutsk", continent: "asia", x: 76, y: 15, adjacent: ["siberia", "yakutsk", "kamchatka", "mongolia"] },
  { id: "yakutsk", name: "Yakutsk", continent: "asia", x: 82, y: 11, adjacent: ["siberia", "irkutsk", "kamchatka"] },
  { id: "kamchatka", name: "Kamchatka", continent: "asia", x: 89, y: 14, adjacent: ["yakutsk", "irkutsk", "japan", "alaska", "mongolia"] },
  { id: "mongolia", name: "Mongolia", continent: "asia", x: 79, y: 21, adjacent: ["china", "siberia", "irkutsk", "kamchatka", "japan"] },
  { id: "japan", name: "Japan", continent: "asia", x: 88, y: 24, adjacent: ["mongolia", "kamchatka"] },
  // Oceania
  { id: "indonesia", name: "Indonesia", continent: "oceania", x: 74, y: 49, adjacent: ["southeast-asia", "new-guinea", "western-australia"] },
  { id: "new-guinea", name: "New Guinea", continent: "oceania", x: 82, y: 54, adjacent: ["indonesia", "eastern-australia", "western-australia"] },
  { id: "western-australia", name: "W Australia", continent: "oceania", x: 80, y: 62, adjacent: ["indonesia", "new-guinea", "eastern-australia"] },
  { id: "eastern-australia", name: "E Australia", continent: "oceania", x: 88, y: 62, adjacent: ["western-australia", "new-guinea"] },
];

export function territoryById(id: string): Territory {
  const territory = TERRITORIES.find((t) => t.id === id);
  if (!territory) throw new Error(`unknown territory ${id}`);
  return territory;
}

export function territoriesOfContinent(continent: Continent): Territory[] {
  return TERRITORIES.filter((t) => t.continent === continent);
}

/** Starting army pool per player count (classic table, capped at 4 players). */
export function startingArmies(playerCount: number): number {
  switch (playerCount) {
    case 2: return 40;
    case 3: return 35;
    case 4: return 30;
    default: return 30;
  }
}

/** Reinforcements at turn start: territories/3 (min 3) + continent bonuses. */
export function baseReinforcements(ownedTerritoryIds: readonly string[]): number {
  const owned = new Set(ownedTerritoryIds);
  let bonus = 0;
  for (const continent of Object.keys(CONTINENT_BONUS) as Continent[]) {
    const territories = territoriesOfContinent(continent);
    if (territories.length > 0 && territories.every((t) => owned.has(t.id))) {
      bonus += CONTINENT_BONUS[continent];
    }
  }
  return Math.max(3, Math.floor(ownedTerritoryIds.length / 3)) + bonus;
}

/* ---------------------------------- cards --------------------------------- */

export type CardIcon = "infantry" | "cavalry" | "cannon" | "wild";

export interface TerritoryCard {
  id: string;
  territoryId: string | null;
  icon: CardIcon;
}

/** 42 territory cards (icons cycle) + 2 wild cards. */
export function buildCardDeck(): TerritoryCard[] {
  const icons: CardIcon[] = ["infantry", "cavalry", "cannon"];
  const deck: TerritoryCard[] = TERRITORIES.map((territory, i) => ({
    id: `card:${territory.id}`,
    territoryId: territory.id,
    icon: icons[i % icons.length] as CardIcon,
  }));
  deck.push({ id: "card:wild-1", territoryId: null, icon: "wild" });
  deck.push({ id: "card:wild-2", territoryId: null, icon: "wild" });
  return deck;
}

/** A valid set: 3 same icon, 3 different icons, or any cards with a wild. */
export function isValidSet(cards: readonly TerritoryCard[]): boolean {
  if (cards.length !== 3) return false;
  const icons = cards.map((c) => c.icon);
  const wilds = icons.filter((i) => i === "wild").length;
  if (wilds >= 1) return true;
  const unique = new Set(icons);
  return unique.size === 1 || unique.size === 3;
}

export function findSet(cards: readonly TerritoryCard[]): TerritoryCard[] | null {
  for (let i = 0; i < cards.length; i += 1) {
    for (let j = i + 1; j < cards.length; j += 1) {
      for (let k = j + 1; k < cards.length; k += 1) {
        const trio = [cards[i], cards[j], cards[k]] as TerritoryCard[];
        if (isValidSet(trio)) return trio;
      }
    }
  }
  return null;
}

/** Escalating trade-in value by the global set count already traded. */
export function tradeInValue(setNumber: number): number {
  const progression = [4, 6, 8, 10, 12, 15];
  if (setNumber <= progression.length) return progression[setNumber - 1] as number;
  return 15 + (setNumber - progression.length) * 5;
}

/* ---------------------------------- battle -------------------------------- */

export interface BattleResult {
  attackerLosses: number;
  defenderLosses: number;
}

/**
 * Compare dice highest-to-highest (ties to the defender). Attacker rolls
 * 1-3 dice, defender 1-2; losses are the armies each side removes.
 */
export function resolveBattle(attackerDice: readonly number[], defenderDice: readonly number[]): BattleResult {
  const attack = [...attackerDice].sort((a, b) => b - a);
  const defend = [...defenderDice].sort((a, b) => b - a);
  const comparisons = Math.min(attack.length, defend.length);
  let attackerLosses = 0;
  let defenderLosses = 0;
  for (let i = 0; i < comparisons; i += 1) {
    if ((attack[i] as number) > (defend[i] as number)) defenderLosses += 1;
    else attackerLosses += 1;
  }
  return { attackerLosses, defenderLosses };
}

export function rollDie(rng: RandomFn): number {
  return 1 + Math.floor(rng() * 6);
}

/** Own-territory path exists between two territories (fortify connectivity). */
export function connectedThroughOwn(
  owned: ReadonlySet<string>,
  from: string,
  to: string,
): boolean {
  if (from === to) return true;
  const visited = new Set<string>([from]);
  const stack = [from];
  while (stack.length > 0) {
    const current = stack.pop() as string;
    for (const next of territoryById(current).adjacent) {
      if (!owned.has(next) || visited.has(next)) continue;
      if (next === to) return true;
      visited.add(next);
      stack.push(next);
    }
  }
  return false;
}

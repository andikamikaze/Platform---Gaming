/*
 * Pure Ticket to Ride rules and USA map data: train-card deck, route
 * claiming, destination tickets, longest-path and scoring helpers.
 * No Phaser, no DOM: shared by the scene, the session and unit tests.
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

export interface City {
  id: string;
  name: string;
  /** Map-space coordinates, roughly 0-100 by 0-70. */
  x: number;
  y: number;
}

export const CITIES: readonly City[] = [
  { id: "vancouver", name: "Vancouver", x: 8, y: 8 },
  { id: "seattle", name: "Seattle", x: 9, y: 16 },
  { id: "portland", name: "Portland", x: 8, y: 27 },
  { id: "san-francisco", name: "San Francisco", x: 9, y: 39 },
  { id: "los-angeles", name: "Los Angeles", x: 17, y: 48 },
  { id: "las-vegas", name: "Las Vegas", x: 24, y: 44 },
  { id: "salt-lake-city", name: "Salt Lake City", x: 26, y: 31 },
  { id: "phoenix", name: "Phoenix", x: 22, y: 56 },
  { id: "boise", name: "Boise", x: 16, y: 22 },
  { id: "calgary", name: "Calgary", x: 20, y: 7 },
  { id: "winnipeg", name: "Winnipeg", x: 38, y: 9 },
  { id: "duluth", name: "Duluth", x: 44, y: 16 },
  { id: "denver", name: "Denver", x: 34, y: 36 },
  { id: "santa-fe", name: "Santa Fe", x: 31, y: 49 },
  { id: "el-paso", name: "El Paso", x: 31, y: 57 },
  { id: "omaha", name: "Omaha", x: 44, y: 30 },
  { id: "kansas-city", name: "Kansas City", x: 47, y: 36 },
  { id: "oklahoma-city", name: "Oklahoma City", x: 47, y: 45 },
  { id: "dallas", name: "Dallas", x: 50, y: 54 },
  { id: "houston", name: "Houston", x: 53, y: 62 },
  { id: "chicago", name: "Chicago", x: 54, y: 22 },
  { id: "st-louis", name: "Saint Louis", x: 53, y: 37 },
  { id: "little-rock", name: "Little Rock", x: 55, y: 46 },
  { id: "memphis", name: "Memphis", x: 58, y: 45 },
  { id: "nashville", name: "Nashville", x: 62, y: 42 },
  { id: "louisville", name: "Louisville", x: 62, y: 34 },
  { id: "new-orleans", name: "New Orleans", x: 57, y: 60 },
  { id: "atlanta", name: "Atlanta", x: 66, y: 50 },
  { id: "toronto", name: "Toronto", x: 64, y: 15 },
  { id: "pittsburgh", name: "Pittsburgh", x: 72, y: 31 },
  { id: "washington", name: "Washington", x: 76, y: 37 },
  { id: "raleigh", name: "Raleigh", x: 72, y: 45 },
  { id: "miami", name: "Miami", x: 74, y: 66 },
  { id: "new-york", name: "New York", x: 79, y: 27 },
  { id: "boston", name: "Boston", x: 83, y: 21 },
  { id: "montreal", name: "Montreal", x: 76, y: 15 },
];

export function cityById(id: string): City {
  const city = CITIES.find((c) => c.id === id);
  if (!city) throw new Error(`unknown city ${id}`);
  return city;
}

export const ROUTE_COLORS = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "pink",
  "black",
  "white",
  "gray",
] as const;
export type TrainColor = (typeof ROUTE_COLORS)[number];
export type CardColor = TrainColor | "loco";

export interface Route {
  id: string;
  from: string;
  to: string;
  length: number;
  color: TrainColor;
  /** Parallel track of a double route, when present. */
  doubleOf?: string;
}

/** [from, to, length, colour] — a trailing "x2" colour string marks a double route. */
const ROUTE_DATA: readonly (readonly [string, string, number, string])[] = [
  ["vancouver", "seattle", 1, "blue"],
  ["vancouver", "calgary", 3, "gray"],
  ["seattle", "portland", 1, "gray"],
  ["seattle", "calgary", 4, "gray"],
  ["portland", "san-francisco", 5, "green"],
  ["portland", "san-francisco", 5, "purple"],
  ["portland", "salt-lake-city", 6, "blue"],
  ["portland", "boise", 6, "purple"],
  ["san-francisco", "los-angeles", 3, "pink"],
  ["san-francisco", "los-angeles", 3, "orange"],
  ["los-angeles", "las-vegas", 2, "gray"],
  ["los-angeles", "phoenix", 3, "gray"],
  ["las-vegas", "salt-lake-city", 3, "orange"],
  ["salt-lake-city", "denver", 3, "red"],
  ["salt-lake-city", "denver", 3, "yellow"],
  ["salt-lake-city", "boise", 3, "gray"],
  ["phoenix", "santa-fe", 3, "gray"],
  ["phoenix", "el-paso", 4, "red"],
  ["phoenix", "denver", 5, "white"],
  ["santa-fe", "el-paso", 2, "blue"],
  ["santa-fe", "denver", 2, "green"],
  ["calgary", "winnipeg", 6, "white"],
  ["winnipeg", "duluth", 4, "black"],
  ["duluth", "toronto", 6, "pink"],
  ["duluth", "omaha", 2, "red"],
  ["duluth", "chicago", 3, "orange"],
  ["duluth", "st-louis", 5, "purple"],
  ["denver", "omaha", 4, "pink"],
  ["denver", "omaha", 4, "black"],
  ["denver", "kansas-city", 4, "black"],
  ["denver", "kansas-city", 4, "orange"],
  ["omaha", "kansas-city", 1, "blue"],
  ["omaha", "kansas-city", 1, "white"],
  ["omaha", "chicago", 4, "blue"],
  ["omaha", "chicago", 4, "green"],
  ["kansas-city", "dallas", 4, "purple"],
  ["kansas-city", "dallas", 4, "red"],
  ["kansas-city", "oklahoma-city", 2, "blue"],
  ["kansas-city", "oklahoma-city", 2, "gray"],
  ["kansas-city", "st-louis", 2, "blue"],
  ["kansas-city", "st-louis", 2, "pink"],
  ["oklahoma-city", "dallas", 1, "gray"],
  ["oklahoma-city", "dallas", 1, "purple"],
  ["oklahoma-city", "el-paso", 5, "yellow"],
  ["oklahoma-city", "little-rock", 2, "green"],
  ["oklahoma-city", "memphis", 4, "orange"],
  ["dallas", "houston", 1, "white"],
  ["dallas", "houston", 1, "gray"],
  ["dallas", "little-rock", 2, "gray"],
  ["dallas", "el-paso", 4, "red"],
  ["houston", "new-orleans", 2, "gray"],
  ["houston", "new-orleans", 2, "black"],
  ["el-paso", "houston", 6, "green"],
  ["little-rock", "memphis", 2, "white"],
  ["little-rock", "st-louis", 2, "gray"],
  ["little-rock", "nashville", 3, "yellow"],
  ["memphis", "nashville", 1, "gray"],
  ["memphis", "new-orleans", 3, "orange"],
  ["memphis", "st-louis", 3, "pink"],
  ["memphis", "atlanta", 1, "black"],
  ["new-orleans", "atlanta", 4, "yellow"],
  ["new-orleans", "miami", 6, "red"],
  ["atlanta", "miami", 5, "blue"],
  ["atlanta", "nashville", 1, "gray"],
  ["atlanta", "raleigh", 2, "gray"],
  ["atlanta", "raleigh", 2, "brown"],
  ["atlanta", "st-louis", 4, "purple"],
  ["atlanta", "louisville", 4, "grey2"],
  ["nashville", "louisville", 2, "gray"],
  ["nashville", "raleigh", 3, "black"],
  ["st-louis", "chicago", 2, "green"],
  ["st-louis", "chicago", 2, "white"],
  ["st-louis", "pittsburgh", 5, "green"],
  ["st-louis", "louisville", 2, "purple"],
  ["chicago", "toronto", 4, "white"],
  ["chicago", "pittsburgh", 3, "black"],
  ["chicago", "pittsburgh", 3, "green"],
  ["louisville", "chicago", 3, "green"],
  ["louisville", "pittsburgh", 4, "orange"],
  ["toronto", "montreal", 3, "blue"],
  ["toronto", "pittsburgh", 2, "gray"],
  ["montreal", "boston", 2, "gray"],
  ["montreal", "new-york", 3, "black"],
  ["boston", "new-york", 2, "yellow"],
  ["boston", "new-york", 2, "red"],
  ["new-york", "washington", 2, "orange"],
  ["new-york", "washington", 2, "green"],
  ["new-york", "pittsburgh", 3, "white"],
  ["new-york", "pittsburgh", 3, "gray"],
  ["pittsburgh", "washington", 2, "green"],
  ["pittsburgh", "raleigh", 2, "gray"],
  ["pittsburgh", "raleigh", 2, "black"],
  ["washington", "raleigh", 2, "gray"],
  ["washington", "raleigh", 2, "orange"],
];

/** "purple"/"brown"/"grey2" are playable colour aliases mapped back to the palette. */
function normalizeColor(raw: string): TrainColor {
  if (raw === "purple") return "pink";
  if (raw === "brown" || raw === "grey2") return "gray";
  return raw as TrainColor;
}

/** Build routes with ids; the second parallel track of a pair links to the first. */
export function buildRoutes(): Route[] {
  const routes: Route[] = [];
  const pairCount = new Map<string, number>();
  for (const [from, to, length, rawColor] of ROUTE_DATA) {
    const key = `${from}|${to}`;
    const seen = pairCount.get(key) ?? 0;
    pairCount.set(key, seen + 1);
    routes.push({
      id: `r${routes.length}`,
      from,
      to,
      length,
      color: normalizeColor(rawColor),
      doubleOf: seen > 0 ? `r${routes.length - 1}` : undefined,
    });
  }
  return routes;
}

export interface DestinationTicket {
  from: string;
  to: string;
  points: number;
}

export const DESTINATIONS: readonly DestinationTicket[] = [
  { from: "los-angeles", to: "new-york", points: 21 },
  { from: "seattle", to: "new-york", points: 22 },
  { from: "duluth", to: "houston", points: 8 },
  { from: "chicago", to: "new-orleans", points: 7 },
  { from: "toronto", to: "miami", points: 10 },
  { from: "vancouver", to: "montreal", points: 20 },
  { from: "portland", to: "phoenix", points: 11 },
  { from: "san-francisco", to: "atlanta", points: 17 },
  { from: "denver", to: "pittsburgh", points: 11 },
  { from: "kansas-city", to: "houston", points: 5 },
  { from: "el-paso", to: "winnipeg", points: 11 },
  { from: "calgary", to: "phoenix", points: 13 },
  { from: "dallas", to: "new-york", points: 15 },
  { from: "montreal", to: "atlanta", points: 9 },
  { from: "seattle", to: "los-angeles", points: 9 },
  { from: "chicago", to: "santa-fe", points: 9 },
  { from: "boston", to: "miami", points: 12 },
  { from: "winnipeg", to: "houston", points: 12 },
  { from: "duluth", to: "miami", points: 10 },
  { from: "vancouver", to: "toronto", points: 12 },
  { from: "denver", to: "el-paso", points: 4 },
  { from: "atlanta", to: "pittsburgh", points: 7 },
  { from: "nashville", to: "raleigh", points: 3 },
  { from: "memphis", to: "miami", points: 9 },
  { from: "st-louis", to: "boston", points: 11 },
  { from: "omaha", to: "miami", points: 10 },
  { from: "phoenix", to: "toronto", points: 16 },
  { from: "las-vegas", to: "boston", points: 16 },
  { from: "salt-lake-city", to: "miami", points: 12 },
  { from: "little-rock", to: "washington", points: 11 },
];

export const DESTINATION_DECK: readonly DestinationTicket[] = DESTINATIONS;

/* ---------------------------------- cards --------------------------------- */

export function buildTrainDeck(rng: RandomFn): CardColor[] {
  const deck: CardColor[] = [];
  for (const color of ROUTE_COLORS) {
    if (color === "gray") continue; // gray routes accept any colour; no gray cards
    for (let i = 0; i < 12; i += 1) deck.push(color);
  }
  for (let i = 0; i < 14; i += 1) deck.push("loco");
  return shuffle(deck, rng);
}

export function emptyHand(): Record<CardColor, number> {
  const hand = {} as Record<CardColor, number>;
  for (const color of [...ROUTE_COLORS, "loco" as const]) hand[color] = 0;
  return hand;
}

export function routePoints(length: number): number {
  return [0, 1, 2, 4, 7, 10, 15][length] ?? 0;
}

export interface ClaimPlan {
  /** Colour cards spent (empty for a gray route paid with locomotives). */
  color: CardColor | null;
  colorCards: number;
  locos: number;
}

/**
 * Plan payment for a route: exact colour cards first, locomotives as wild
 * substitutes. Gray routes may be paid with any single colour set.
 */
export function planClaim(hand: Readonly<Record<CardColor, number>>, route: Route): ClaimPlan | null {
  const locos = hand.loco ?? 0;
  if (route.color !== "gray") {
    const have = hand[route.color] ?? 0;
    const colorCards = Math.min(have, route.length);
    const need = route.length - colorCards;
    if (need > locos) return null;
    return { color: route.color, colorCards, locos: need };
  }
  // Gray: prefer the largest single-colour stack, locomotives fill the rest.
  const colors = ROUTE_COLORS.filter((c) => c !== "gray");
  let best: CardColor | null = null;
  let bestCount = -1;
  for (const color of colors) {
    const count = hand[color] ?? 0;
    if (count > bestCount) {
      best = color;
      bestCount = count;
    }
  }
  const usable = Math.min(bestCount, route.length);
  const need = route.length - usable;
  if (need > locos) return null;
  if (usable === 0) return { color: null, colorCards: 0, locos: route.length };
  return { color: best, colorCards: usable, locos: need };
}

/* --------------------------------- scoring -------------------------------- */

/** Adjacency of a player's claimed routes by city id. */
export function adjacencyOf(routes: readonly Route[]): Map<string, { route: Route; next: string }[]> {
  const map = new Map<string, { route: Route; next: string }[]>();
  const add = (from: string, route: Route, next: string): void => {
    const list = map.get(from) ?? [];
    list.push({ route, next });
    map.set(from, list);
  };
  for (const route of routes) {
    add(route.from, route, route.to);
    add(route.to, route, route.from);
  }
  return map;
}

/** True when the two cities are connected through the player's own routes. */
export function ticketCompleted(
  owned: readonly Route[],
  from: string,
  to: string,
): boolean {
  const adjacency = adjacencyOf(owned);
  const visited = new Set<string>([from]);
  const stack = [from];
  while (stack.length > 0) {
    const city = stack.pop() as string;
    if (city === to) return true;
    for (const edge of adjacency.get(city) ?? []) {
      if (!visited.has(edge.next)) {
        visited.add(edge.next);
        stack.push(edge.next);
      }
    }
  }
  return false;
}

/**
 * Longest continuous path (sum of route lengths, each route used at most
 * once). Depth-first search over the owned trail graph with a step budget.
 */
export function longestPathLength(owned: readonly Route[]): number {
  if (owned.length === 0) return 0;
  const adjacency = adjacencyOf(owned);
  let best = 0;
  let budget = 400_000;
  const starts = [...adjacency.keys()];
  const used = new Set<string>();
  const dfs = (city: string, length: number): void => {
    if (budget-- <= 0) return;
    if (length > best) best = length;
    for (const edge of adjacency.get(city) ?? []) {
      if (used.has(edge.route.id)) continue;
      used.add(edge.route.id);
      dfs(edge.next, length + edge.route.length);
      used.delete(edge.route.id);
    }
  };
  for (const start of starts) dfs(start, 0);
  return best;
}

/** Double-route legality for the current player count and claims. */
export function canClaimDouble(
  route: Route,
  claimedBy: ReadonlyMap<string, number>,
  seat: number,
  playerCount: number,
): boolean {
  if (!route.doubleOf) return true;
  const partnerOwner = claimedBy.get(route.doubleOf);
  if (partnerOwner === undefined) return true;
  if (partnerOwner === seat) return false;
  // In 2-3 player games the second track is blocked once claimed.
  return playerCount >= 4;
}

export function formatTicket(ticket: DestinationTicket): string {
  return `${cityById(ticket.from).name} - ${cityById(ticket.to).name} (${ticket.points})`;
}

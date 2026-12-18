/*
 * Escape Room campaign: the 100 handcrafted rooms from
 * Gaming/escape-room.js (SPECS + buildStaticLevels) plus the deterministic
 * endless generator for level 101+. No Phaser, no DOM.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign } from "../../engine/levels/types";
import { roomTheme } from "./rooms";
import {
  CAMPAIGN_LEVELS,
  FREE_CARRIERS,
  FREE_SOURCES,
  buildLayoutFromSpec,
  generateLayout,
  levelName,
  mulberry32,
  shuffle,
  solveLevel,
  validateLayout,
  type CarrierId,
  type ContainerId,
  type EscapeRoomLevel,
  type FreeSourceId,
  type LayoutSpec,
  type OrderLocation,
} from "./logic";

const CONT: Record<"A" | "B" | "C", ContainerId[]> = {
  A: ["desk"],
  B: ["desk", "vent"],
  C: ["desk", "vent", "safe"],
};

type LevelSpec = readonly [
  FreeSourceId,
  OrderLocation,
  CarrierId,
  CarrierId,
  CarrierId,
  CarrierId,
  number,
  number,
  number,
  number,
];

/**
 * 100 handcrafted curated specs, ported verbatim from the legacy SPECS table.
 * Each entry: [keySource, orderLoc, c1, c2, c3, c4, d1, d2, d3, d4].
 * Containers/poster are derived from the level tier:
 * 1-10 desk only, 11-20 + vent, 21-40 + safe, 41-100 + poster/UV.
 */
export const LEGACY_SPECS: readonly LevelSpec[] = [
  // 1-10: Ruang Belajar tutorial, desk only, painting order, 3 free + desk carriers
  ["rug", "painting", "clock", "books", "blooms", "desk", 1, 2, 3, 4],
  ["sofa", "painting", "books", "clock", "desk", "blooms", 3, 1, 4, 2],
  ["bin", "painting", "blooms", "desk", "clock", "books", 5, 2, 1, 3],
  ["rug", "painting", "clock", "blooms", "books", "desk", 2, 4, 1, 5],
  ["sofa", "painting", "desk", "clock", "books", "blooms", 6, 3, 2, 1],
  ["bin", "painting", "books", "blooms", "desk", "clock", 4, 5, 2, 3],
  ["rug", "painting", "clock", "desk", "blooms", "books", 7, 1, 3, 2],
  ["sofa", "painting", "blooms", "books", "clock", "desk", 2, 6, 4, 1],
  ["bin", "painting", "desk", "blooms", "books", "clock", 3, 1, 5, 4],
  ["rug", "painting", "books", "clock", "desk", "blooms", 8, 2, 1, 6],
  // 11-20: Kantor, add vent, order can be in desk/vent
  ["sofa", "desk", "clock", "books", "vent", "blooms", 2, 3, 4, 1],
  ["bin", "vent", "books", "vent", "clock", "desk", 5, 1, 2, 3],
  ["rug", "desk", "blooms", "clock", "desk", "vent", 1, 6, 2, 4],
  ["sofa", "vent", "clock", "vent", "books", "blooms", 3, 2, 5, 1],
  ["bin", "desk", "desk", "books", "clock", "vent", 4, 1, 3, 2],
  ["rug", "vent", "vent", "blooms", "clock", "books", 2, 7, 1, 4],
  ["sofa", "desk", "books", "desk", "vent", "clock", 6, 3, 1, 2],
  ["bin", "vent", "clock", "books", "vent", "blooms", 1, 4, 3, 5],
  ["rug", "desk", "blooms", "vent", "desk", "clock", 5, 2, 4, 1],
  ["sofa", "vent", "desk", "clock", "blooms", "vent", 3, 8, 2, 1],
  // 21-30: add safe, no poster
  ["bin", "desk", "clock", "desk", "safe", "books", 4, 1, 2, 3],
  ["rug", "vent", "books", "safe", "vent", "clock", 2, 5, 1, 6],
  ["sofa", "safe", "blooms", "desk", "clock", "safe", 3, 2, 7, 1],
  ["bin", "desk", "safe", "books", "desk", "blooms", 1, 4, 3, 2],
  ["rug", "vent", "clock", "vent", "safe", "books", 6, 1, 2, 5],
  ["sofa", "safe", "desk", "blooms", "safe", "clock", 2, 3, 1, 4],
  ["bin", "desk", "books", "clock", "desk", "safe", 5, 2, 6, 1],
  ["rug", "vent", "safe", "vent", "books", "blooms", 1, 3, 4, 2],
  ["sofa", "safe", "clock", "safe", "desk", "books", 7, 2, 1, 3],
  ["bin", "desk", "blooms", "desk", "vent", "safe", 2, 4, 1, 5],
  // 31-40: safe, harder combos
  ["rug", "vent", "desk", "safe", "clock", "books", 3, 1, 5, 2],
  ["sofa", "safe", "vent", "clock", "safe", "blooms", 4, 6, 1, 3],
  ["bin", "desk", "books", "desk", "safe", "vent", 2, 1, 3, 4],
  ["rug", "vent", "safe", "blooms", "vent", "desk", 5, 2, 4, 1],
  ["sofa", "safe", "clock", "books", "safe", "desk", 1, 7, 2, 3],
  ["bin", "desk", "vent", "desk", "blooms", "safe", 6, 3, 1, 2],
  ["rug", "vent", "books", "safe", "clock", "vent", 2, 1, 4, 5],
  ["sofa", "safe", "desk", "vent", "safe", "books", 3, 2, 5, 1],
  ["bin", "desk", "blooms", "clock", "desk", "vent", 8, 1, 2, 4],
  ["rug", "safe", "safe", "books", "blooms", "desk", 1, 3, 2, 6],
  // 41-50: poster+UV appears, all containers
  ["sofa", "desk", "poster", "clock", "desk", "books", 2, 4, 1, 3],
  ["bin", "vent", "clock", "poster", "vent", "blooms", 5, 1, 3, 2],
  ["rug", "safe", "books", "desk", "poster", "clock", 3, 2, 6, 1],
  ["sofa", "desk", "poster", "blooms", "safe", "desk", 1, 4, 2, 5],
  ["bin", "vent", "vent", "poster", "clock", "books", 6, 2, 1, 3],
  ["rug", "safe", "desk", "books", "poster", "safe", 2, 5, 1, 4],
  ["sofa", "desk", "clock", "poster", "desk", "blooms", 4, 3, 2, 1],
  ["bin", "vent", "poster", "vent", "books", "safe", 1, 2, 7, 3],
  ["rug", "safe", "blooms", "poster", "clock", "desk", 3, 1, 4, 2],
  ["sofa", "desk", "safe", "desk", "poster", "books", 5, 2, 1, 6],
  // 51-60: poster mixes, trickier orderLoc
  ["bin", "vent", "clock", "books", "poster", "vent", 2, 3, 4, 1],
  ["rug", "safe", "poster", "desk", "blooms", "safe", 7, 1, 2, 3],
  ["sofa", "desk", "books", "poster", "clock", "desk", 1, 5, 3, 2],
  ["bin", "vent", "vent", "blooms", "poster", "safe", 4, 2, 1, 6],
  ["rug", "safe", "desk", "poster", "books", "clock", 3, 1, 5, 2],
  ["sofa", "desk", "poster", "safe", "desk", "blooms", 2, 6, 1, 4],
  ["bin", "vent", "clock", "vent", "poster", "books", 8, 1, 2, 3],
  ["rug", "safe", "blooms", "desk", "safe", "poster", 1, 3, 4, 2],
  ["sofa", "desk", "books", "clock", "poster", "vent", 5, 2, 1, 7],
  ["bin", "safe", "poster", "books", "desk", "safe", 2, 4, 3, 1],
  // 61-70: advanced, order in safe/vent often
  ["rug", "vent", "safe", "poster", "vent", "clock", 3, 1, 2, 5],
  ["sofa", "safe", "desk", "books", "poster", "safe", 6, 2, 4, 1],
  ["bin", "desk", "clock", "safe", "desk", "poster", 1, 3, 5, 2],
  ["rug", "vent", "poster", "vent", "blooms", "desk", 4, 2, 1, 3],
  ["sofa", "safe", "books", "poster", "safe", "clock", 2, 7, 1, 4],
  ["bin", "desk", "vent", "desk", "poster", "blooms", 5, 1, 3, 2],
  ["rug", "vent", "clock", "books", "vent", "poster", 1, 4, 2, 6],
  ["sofa", "safe", "poster", "safe", "desk", "books", 3, 2, 5, 1],
  ["bin", "desk", "blooms", "poster", "clock", "safe", 8, 1, 2, 4],
  ["rug", "vent", "desk", "vent", "poster", "books", 2, 3, 1, 5],
  // 71-80: complex, all features
  ["sofa", "safe", "poster", "clock", "safe", "desk", 4, 1, 6, 2],
  ["bin", "desk", "books", "poster", "vent", "safe", 1, 5, 2, 3],
  ["rug", "vent", "safe", "blooms", "poster", "vent", 7, 2, 1, 4],
  ["sofa", "safe", "clock", "desk", "safe", "poster", 3, 1, 4, 2],
  ["bin", "desk", "poster", "books", "desk", "vent", 2, 6, 3, 1],
  ["rug", "vent", "vent", "poster", "safe", "clock", 5, 1, 2, 4],
  ["sofa", "safe", "books", "safe", "poster", "blooms", 1, 3, 2, 8],
  ["bin", "desk", "desk", "clock", "poster", "safe", 4, 2, 5, 1],
  ["rug", "vent", "poster", "vent", "books", "desk", 6, 3, 1, 2],
  ["sofa", "safe", "blooms", "poster", "safe", "clock", 2, 1, 4, 7],
  // 81-90: hard, varied order locations
  ["bin", "desk", "clock", "poster", "desk", "safe", 3, 5, 1, 2],
  ["rug", "vent", "books", "safe", "poster", "vent", 1, 2, 6, 4],
  ["sofa", "safe", "poster", "desk", "clock", "safe", 4, 1, 3, 2],
  ["bin", "desk", "vent", "books", "desk", "poster", 7, 2, 1, 5],
  ["rug", "vent", "safe", "poster", "vent", "blooms", 2, 3, 4, 1],
  ["sofa", "safe", "desk", "clock", "poster", "safe", 5, 1, 2, 6],
  ["bin", "desk", "poster", "desk", "books", "vent", 1, 4, 3, 2],
  ["rug", "vent", "blooms", "poster", "safe", "clock", 8, 2, 1, 3],
  ["sofa", "safe", "books", "vent", "poster", "safe", 3, 1, 5, 2],
  ["bin", "desk", "clock", "poster", "desk", "books", 2, 6, 1, 4],
  // 91-100: master, all mechanics tight
  ["rug", "vent", "poster", "safe", "vent", "clock", 4, 1, 2, 7],
  ["sofa", "safe", "desk", "poster", "books", "safe", 1, 3, 5, 2],
  ["bin", "desk", "books", "clock", "poster", "vent", 6, 2, 1, 3],
  ["rug", "vent", "safe", "poster", "desk", "blooms", 2, 4, 1, 5],
  ["sofa", "safe", "clock", "books", "safe", "poster", 3, 1, 7, 2],
  ["bin", "desk", "poster", "vent", "desk", "clock", 5, 2, 3, 1],
  ["rug", "vent", "books", "poster", "safe", "desk", 1, 8, 2, 4],
  ["sofa", "safe", "desk", "clock", "poster", "books", 4, 3, 1, 6],
  ["bin", "desk", "poster", "blooms", "vent", "safe", 2, 1, 5, 3],
  ["rug", "safe", "clock", "poster", "desk", "books", 7, 2, 4, 1],
];

const ALL_CARRIER_POOL: readonly CarrierId[] = [
  "clock",
  "books",
  "blooms",
  "desk",
  "vent",
  "safe",
  "poster",
];

/** Port of the legacy buildStaticLevels, including its deterministic repair. */
export function buildStaticLevels(): EscapeRoomLevel[] {
  const levels: EscapeRoomLevel[] = [];

  for (let i = 0; i < CAMPAIGN_LEVELS; i += 1) {
    const level = i + 1;
    const spec = LEGACY_SPECS[i];
    if (!spec) continue;
    const containers =
      level <= 10 ? [...CONT.A] : level <= 20 ? [...CONT.B] : [...CONT.C];
    const poster = level >= 41;
    const [keySourceRaw, orderLocRaw, c1, c2, c3, c4, d1, d2, d3, d4] = spec;
    const order: CarrierId[] = [c1, c2, c3, c4];
    const carriers = Array.from(new Set(order));

    const allowedCarriers = new Set<CarrierId>([
      ...FREE_CARRIERS,
      ...containers,
      ...(poster ? (["poster"] as CarrierId[]) : []),
    ]);
    for (let k = 0; k < carriers.length; k += 1) {
      const carrier = carriers[k];
      if (carrier !== undefined && !allowedCarriers.has(carrier)) carriers[k] = "desk";
    }
    for (let k = 0; k < order.length; k += 1) {
      const carrier = order[k];
      if (carrier !== undefined && !allowedCarriers.has(carrier)) order[k] = "desk";
    }
    for (const carrier of order) if (!carriers.includes(carrier)) carriers.push(carrier);
    while (carriers.length < 4) {
      const candidate = ALL_CARRIER_POOL.find((carrier) => allowedCarriers.has(carrier) && !carriers.includes(carrier));
      if (!candidate) break;
      carriers.push(candidate);
    }
    if (carriers.length > 4) carriers.length = 4;
    for (let k = 0; k < 4; k += 1) {
      const carrier = carriers[k];
      if (carrier === undefined) continue;
      const current = order[k];
      if (current === undefined || !carriers.includes(current)) {
        order[k] = carriers[k % carriers.length] ?? carrier;
      }
    }

    const digitMap: Partial<Record<CarrierId, number>> = {};
    const digits = [d1, d2, d3, d4];
    order.forEach((carrier, index) => {
      digitMap[carrier] = Math.max(1, Math.min(9, Math.floor(digits[index] ?? 1)));
    });
    for (const carrier of carriers) {
      if (!digitMap[carrier]) digitMap[carrier] = 1 + ((level + carrier.length) % 9);
    }

    let orderLoc: OrderLocation = orderLocRaw;
    if (orderLoc !== "painting" && !containers.includes(orderLoc)) orderLoc = containers[0] ?? "desk";
    if (level === 1) orderLoc = "painting";

    const layoutSpec: LayoutSpec = {
      level,
      seed: (level * 2654435761) >>> 0,
      containers,
      poster,
      keySource: (FREE_SOURCES as readonly string[]).includes(keySourceRaw) ? keySourceRaw : "rug",
      carriers,
      order,
      orderLoc,
      digitMap,
    };

    let layout = buildLayoutFromSpec(layoutSpec);
    if (!validateLayout(layout)) {
      // Deterministic repair, same as the legacy game.
      layoutSpec.orderLoc = "painting";
      layout = buildLayoutFromSpec(layoutSpec);
      if (!validateLayout(layout)) {
        layoutSpec.carriers = (["clock", "books", "blooms", "desk"] as CarrierId[])
          .filter((carrier) => allowedCarriers.has(carrier))
          .slice(0, 4);
        while (layoutSpec.carriers.length < 4) layoutSpec.carriers.push("desk");
        layoutSpec.order = layoutSpec.carriers.slice();
        layoutSpec.digitMap = {
          [layoutSpec.carriers[0] ?? "clock"]: 1,
          [layoutSpec.carriers[1] ?? "books"]: 2,
          [layoutSpec.carriers[2] ?? "blooms"]: 3,
          [layoutSpec.carriers[3] ?? "desk"]: 4,
        };
        layout = buildLayoutFromSpec(layoutSpec);
      }
    }
    layout.id = level;
    levels.push(layout);
  }

  return levels;
}

/** Guaranteed-valid room used only if the endless generator ever runs dry. */
function fallbackLayout(index: number, seed: number): EscapeRoomLevel {
  const random = mulberry32(seed);
  const carriers: CarrierId[] = ["clock", "books", "blooms", "desk"];
  const order = shuffle(carriers, random);
  const digitMap: Partial<Record<CarrierId, number>> = {};
  carriers.forEach((carrier, position) => {
    digitMap[carrier] = 1 + ((index + position * 3) % 9);
  });
  return buildLayoutFromSpec({
    level: index,
    seed,
    containers: ["desk", "vent", "safe"],
    poster: false,
    keySource: "rug",
    carriers,
    order,
    orderLoc: "painting",
    digitMap,
  });
}

/** Deterministic endless room for level 101+, validated before it is used. */
export function generateEndlessLevel(index: number): EscapeRoomLevel {
  if (!Number.isInteger(index) || index < 101) {
    throw new Error(`Escape Room endless levels start at 101, got ${index}.`);
  }
  const seed = (index * 1103515245 + 12345) >>> 0;
  for (let tries = 0; tries < 200; tries += 1) {
    const layout = generateLayout(index, (seed + tries * 1013) >>> 0);
    if (validateLayout(layout) && solveLevel(layout)) return layout;
  }
  return fallbackLayout(index, seed);
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

export const escapeRoomCampaign: LevelCampaign<EscapeRoomLevel> = {
  gameId: "escape-room",
  levels: staticLevels("escape-room", buildStaticLevels(), { difficulty: difficultyFor }),
  generate(index) {
    if (!Number.isInteger(index) || index < 101) {
      throw new Error(`Escape Room endless levels start at 101, got ${index}.`);
    }
    return {
      id: `escape-room-${index}`,
      index,
      difficulty: 10,
      data: generateEndlessLevel(index),
    };
  },
};

/** Level data for an index: the 100 static rooms, then generated rooms. */
export function levelConfig(index: number): EscapeRoomLevel {
  const level = getLevel(escapeRoomCampaign, index).data;
  const theme = roomTheme(index);
  return theme ? { ...level, name: theme.name } : level;
}

export { CAMPAIGN_LEVELS, levelName };

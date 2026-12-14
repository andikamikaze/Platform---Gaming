import { describe, expect, it } from "vitest";
import { MIX, VGA, cartridge } from "./palette";

/** Every game in the Action category; each must have its own cartridge. */
const ACTION_GAMES = [
  "clash-smash",
  "fruit-slice",
  "knife-throw",
  "gta",
  "space-shooter",
  "stickman-fighter",
  "stickman-hack-slash",
  "stickman-ninja",
  "tank-battle",
  "whack-a-mole",
  "zombie-survival",
];

const ADVENTURE_GAMES = ["cave-explorer", "dungeon", "escape-room", "haunted-house", "lost-island"];

const ARCADE_GAMES = [
  "airplane-combat",
  "battle-royale",
  "car-driving-simulator",
  "cat-crash",
  "cat-vs-dog",
  "cats-wars",
  "count-master",
  "flight-simulator",
  "hole-io",
  "marble-blast",
  "mob-control",
  "motorcycle-simulator",
  "pac-man",
  "paper-io",
  "pong",
  "rally-racer",
  "reflex-race",
  "road-crossing",
  "ship-combat",
  "ship-simulator",
  "snake",
  "snakes-io",
  "space-invaders",
  "sprout-defense",
  "star-catcher",
  "stickman-beat-em-up",
  "stickman-shooter",
  "tank-combat",
  "tetris",
  "truck-simulator",
];

describe("pixel palette", () => {
  it("defines a distinct field and shade for every Action game", () => {
    for (const id of ACTION_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Adventure game", () => {
    for (const id of ADVENTURE_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Arcade game", () => {
    for (const id of ARCADE_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("keeps base colours and mixes as RGB integers", () => {
    for (const color of [...Object.values(VGA), ...Object.values(MIX)]) {
      expect(Number.isInteger(color)).toBe(true);
      expect(color).toBeGreaterThanOrEqual(0);
      expect(color).toBeLessThanOrEqual(0xffffff);
    }
  });
});

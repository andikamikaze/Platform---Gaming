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
  "angry-birds",
  "battle-royale",
  "car-driving-simulator",
  "cat-vs-dog",
  "cats-wars",
  "count-master",
  "flappy-bird",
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
  "plants-vs-zombies",
  "star-catcher",
  "stickman-beat-em-up",
  "stickman-shooter",
  "tank-combat",
  "tetris",
  "truck-simulator",
];

const BOARD_GAMES = [
  "battleship",
  "carrom",
  "checkers",
  "chess",
  "chomp",
  "connect-four",
  "domino",
  "dots-and-boxes",
  "ludo",
  "monopoly",
  "pesta-bintang",
  "reversi",
  "sling-puck",
  "snakes-and-ladders",
  "sorry",
  "tic-tac-toe",
];

const CARDS_GAMES = ["freecell", "poker", "solitaire", "uno"];

const CASINO_GAMES = [
  "blackjack",
  "dice-roller",
  "farkle",
  "lucky-wheel",
  "roulette",
  "slot-machine",
  "yahtzee",
];

const CASUAL_GAMES = ["bubble-shooter", "charades", "imposter", "number-hunt", "pool", "stack-tower"];

const EDUCATIONAL_GAMES = [
  "alphabet-learning",
  "alphabet-match",
  "count-the-cube",
  "dont-blink",
  "geography-quiz",
  "guess-who",
  "math-challenge",
  "number-learning",
  "periodic-quiz",
];

const KIDS_GAMES = ["balloon-pop", "counting-farm", "odd-one-out", "pattern-party", "shape-sorter"];

const MUSIC_GAMES = ["beat-maker", "edm-pad", "music-memory", "piano-tiles", "virtual-piano"];

const RPG_GAMES = ["one-page-quest", "sword-master"];

const RACING_GAMES = ["drag-strip", "hill-climb", "lane-rush", "rally-racer", "slot-cars"];

const TRIVIA_GAMES = ["emoji-guess", "target-24", "true-or-false"];

const WORDS_GAMES = [
  "word-builder",
  "crossword",
  "wordle",
  "word-guess",
  "word-finder",
  "word-chain",
  "word-search",
];

const STRATEGY_GAMES = [
  "alien-siege",
  "banking-empire",
  "city-take-over",
  "clash-quest",
  "clash-royale",
  "clash-tactic",
  "clash-village",
  "hexa-polis",
  "mafia-empire",
  "military-empire-tycoon",
  "pemimpin-nusantara",
  "police-empire-tycoon",
  "poly-tribes",
  "railway-empire-tycoon",
  "rise-of-empires",
  "stickman-war",
  "tower-guard",
];

const SPORTS_GAMES = [
  "arena-battle",
  "badminton",
  "basketball-shot",
  "bowling",
  "golf",
  "soccer",
  "tennis",
];

const SIMULATION_GAMES = [
  "airport-empire",
  "city-builder",
  "courthouse-empire-tycoon",
  "farming",
  "livestock-empire",
  "port-empire-tycoon",
  "prison-empire-tycoon",
  "public-empire-tycoon",
  "supermarket-empire",
  "traffic-control",
  "train-simulator",
  "truck-empire-tycoon",
  "war-of-survivors",
];

const PUZZLE_GAMES = [
  "arrow-maze",
  "block-color",
  "block-fill",
  "block-paint",
  "block-pop",
  "block-puzzle",
  "block-shift",
  "border-desk",
  "bridge-construction-sim",
  "food-match-swipe",
  "jigsaw-puzzle",
  "little-detective",
  "mahjong",
  "maze-escape",
  "minesweeper",
  "nonogram",
  "number-connect",
  "number-link",
  "number-merge",
  "nuts-sort",
  "pairs-memory",
  "parking-jam",
  "petdoku",
  "pipe-connect",
  "pusher-square",
  "remember-where",
  "salah-sambung",
  "screw-out",
  "shape-merge",
  "shikaku",
  "sliding-puzzle",
  "sudoku",
  "tangram",
  "tap-match",
  "triple",
  "water-sort",
  "who-is-it",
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

  it("defines a distinct field and shade for every Board game", () => {
    for (const id of BOARD_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Cards game", () => {
    for (const id of CARDS_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Casino game", () => {
    for (const id of CASINO_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Casual game", () => {
    for (const id of CASUAL_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Educational game", () => {
    for (const id of EDUCATIONAL_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Kids game", () => {
    for (const id of KIDS_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Music game", () => {
    for (const id of MUSIC_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every RPG game", () => {
    for (const id of RPG_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Racing game", () => {
    for (const id of RACING_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Trivia game", () => {
    for (const id of TRIVIA_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Words game", () => {
    for (const id of WORDS_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Strategy game", () => {
    for (const id of STRATEGY_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Sports game", () => {
    for (const id of SPORTS_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Simulation game", () => {
    for (const id of SIMULATION_GAMES) {
      const colors = cartridge(id);
      expect(colors.field, id).not.toBe(colors.fieldDeep);
      expect(colors.surface, id).not.toBe(colors.surfaceDeep);
    }
  });

  it("defines a distinct field and shade for every Puzzle game", () => {
    for (const id of PUZZLE_GAMES) {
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

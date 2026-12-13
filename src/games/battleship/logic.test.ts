import { describe, expect, it } from "vitest";
import {
  type BattleshipState,
  COSTS,
  HIT_PAY,
  INCOME,
  aiPick,
  aiTurn,
  allSunk,
  canPlace,
  cellsOf,
  createSeededRandom,
  createPlayer,
  createState,
  fire,
  generateFleet,
  passTurn,
  placeFleetFromSpec,
  placeMine,
  placeShip,
  prepareAi,
  startBattle,
  useAircraft,
  useEmp,
  useNuclear,
  useRadar,
  useRepair,
  useStrike,
  useSubmarine,
  useTorpedo,
} from "./logic";

/** Carrier..Destroyer, all horizontal in column 0: predictable targets. */
const TEST_FLEET = [
  [0, 0, 1],
  [2, 0, 1],
  [4, 0, 1],
  [6, 0, 1],
  [8, 0, 1],
] as const;

function makeState(overrides: Partial<Parameters<typeof createState>[0]> = {}): BattleshipState {
  const state = createState({
    level: 1,
    levelName: "Test",
    objective: "Sink the enemy fleet",
    aiSkill: 2,
    shotLimit: 0,
    playerMoney: 90,
    aiMoney: 60,
    ...overrides,
  });
  placeFleetFromSpec(state.players[0], TEST_FLEET);
  placeFleetFromSpec(state.players[1], TEST_FLEET);
  state.phase = "battle";
  state.turn = 0;
  return state;
}

function mark(grid: number[][], r: number, c: number, value: number): void {
  const line = grid[r];
  if (line) line[c] = value;
}

describe("battleship grid helpers", () => {
  it("builds ship cells for both orientations and rejects overflow", () => {
    expect(cellsOf(0, 0, 5, true)).toHaveLength(5);
    expect(cellsOf(0, 0, 3, false)).toEqual([
      [0, 0],
      [1, 0],
      [2, 0],
    ]);
    expect(cellsOf(8, 0, 5, false)).toBeNull();
    expect(cellsOf(0, 9, 2, true)).toBeNull();
  });

  it("keeps a one-cell buffer around every hull", () => {
    const grid: number[][] = Array.from({ length: 10 }, () => Array.from({ length: 10 }, () => -1));
    mark(grid, 0, 0, 0);
    expect(canPlace(grid, 1, 0, 3, true)).toBe(false);
    expect(canPlace(grid, 0, 1, 3, true)).toBe(false);
    expect(canPlace(grid, 3, 3, 3, true)).toBe(true);
  });

  it("places ships once and refuses overlaps", () => {
    const player = createPlayer("test", 60);
    expect(placeShip(player, 0, 0, 0, true)).toBe(true);
    expect(placeShip(player, 1, 0, 0, true)).toBe(false);
    expect(placeShip(player, 1, 0, 3, true)).toBe(false);
    expect(placeShip(player, 1, 5, 5, true)).toBe(true);
  });
});

describe("battleship fleets", () => {
  it("generates deterministic, legal endless fleets", () => {
    for (const seed of [1, 42, 1234, 0xdeadbeef]) {
      const first = generateFleet(seed);
      const second = generateFleet(seed);
      expect(first).toEqual(second);
      const player = createState({
        level: 1,
        levelName: "Test",
        objective: "Sink the enemy fleet",
        aiSkill: 2,
        shotLimit: 0,
        playerMoney: 60,
        aiMoney: 60,
      }).players[1];
      expect(placeFleetFromSpec(player, first)).toBe(true);
      expect(player.ships.every((ship) => ship.cells !== null)).toBe(true);
    }
  });

  it("places the AI fleet from a level spec and lays its mines", () => {
    const state = createState({
      level: 1,
      levelName: "Test",
      objective: "Sink the enemy fleet",
      aiSkill: 2,
      shotLimit: 0,
      playerMoney: 90,
      aiMoney: 60,
    });
    prepareAi(state, TEST_FLEET, 2, createSeededRandom(5));
    expect(state.players[1].ships.every((ship) => ship.cells !== null)).toBe(true);
    expect(state.players[1].ready).toBe(true);
    expect(state.players[1].mines.length).toBeLessThanOrEqual(2);
  });

  it("starts the battle on a seeded first turn", () => {
    const state = makeState();
    startBattle(state, () => 0.1);
    expect(state.phase).toBe("battle");
    expect(state.turn).toBe(0);
    startBattle(state, () => 0.9);
    expect(state.turn).toBe(1);
  });
});

describe("battleship combat", () => {
  it("pays for a hit and keeps the turn", () => {
    const state = makeState();
    const money = state.players[0].money;
    expect(fire(state, 0, 0, 0)).toBe(true);
    expect(state.turn).toBe(0);
    expect(state.players[0].money).toBe(money + HIT_PAY);
    expect(state.players[0].shots["0,0"]).toBe("hit");
  });

  it("passes the turn on a miss and pays income to the next player", () => {
    const state = makeState();
    const money = state.players[1].money;
    expect(fire(state, 0, 9, 9)).toBe(true);
    expect(state.turn).toBe(1);
    expect(state.players[1].money).toBe(money + INCOME);
    expect(state.players[0].shots["9,9"]).toBe("miss");
  });

  it("refuses illegal shots", () => {
    const state = makeState();
    expect(fire(state, 1, 0, 0)).toBe(false);
    fire(state, 0, 9, 9);
    expect(fire(state, 1, 10, 0)).toBe(false); // out of bounds
    state.turn = 0;
    fire(state, 0, 0, 0);
    expect(fire(state, 0, 0, 0)).toBe(false); // already fired there
  });

  it("sinks a ship and reveals all of its cells", () => {
    const state = makeState();
    for (let col = 0; col < 5; col += 1) fire(state, 0, 0, col);
    const carrier = state.players[1].ships[0];
    expect(carrier?.sunk).toBe(true);
    expect(state.players[0].shots["0,4"]).toBe("sunk");
  });

  it("wins when the whole enemy fleet is sunk", () => {
    const state = makeState();
    for (const ship of state.players[1].ships) {
      for (const [r, c] of ship.cells ?? []) {
        if (state.phase === "over") break;
        fire(state, 0, r, c);
      }
    }
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
    expect(allSunk(state.players[1])).toBe(true);
  });

  it("detonates mines and stuns the attacker", () => {
    const state = makeState();
    state.players[1].mines.push([9, 9]);
    fire(state, 0, 9, 9);
    expect(state.players[0].stun).toBe(true);
    expect(state.turn).toBe(1);
  });

  it("skips the turn of a stunned player", () => {
    const state = makeState();
    state.turn = 1;
    state.players[0].stun = true;
    passTurn(state, 1);
    expect(state.turn).toBe(1);
    expect(state.players[0].stun).toBe(false);
  });

  it("ends the level when the shot limit is spent", () => {
    const state = makeState({ shotLimit: 1 });
    fire(state, 0, 9, 9);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(1);
    expect(state.reason).toBe("shotlimit");
  });
});

describe("battleship weapons", () => {
  it("radar scans a 3x3 area and passes the turn", () => {
    const state = makeState();
    expect(useRadar(state, 0, 5, 5)).toBe(true);
    expect(Object.keys(state.players[0].scans)).toHaveLength(9);
    expect(state.turn).toBe(1);
    expect(state.players[0].money).toBe(90 - COSTS.radar);
  });

  it("torpedo stops at the first ship", () => {
    const state = makeState();
    expect(useTorpedo(state, 0, 0, 0, true)).toBe(true);
    expect(state.players[0].shots["0,0"]).toBe("hit");
    expect(state.players[0].shots["0,1"]).toBeUndefined();
  });

  it("aircraft bombs a 3x2 footprint", () => {
    const state = makeState();
    expect(useAircraft(state, 0, 0, 0)).toBe(true);
    expect(state.players[0].shots["0,0"]).toBe("hit");
    expect(state.players[0].shots["0,1"]).toBe("hit");
    expect(state.turn).toBe(0); // two hits keep the turn
  });

  it("nuclear sinks every ship in the blast", () => {
    const state = makeState({ playerMoney: 200 });
    expect(useNuclear(state, 0, 0, 0)).toBe(true);
    expect(state.players[1].ships[0]?.sunk).toBe(true);
    expect(state.players[0].money).toBe(200 - COSTS.nuclear + 25);
  });

  it("submarine guarantees one hit and keeps the turn", () => {
    const state = makeState();
    expect(useSubmarine(state, 0, createSeededRandom(9))).toBe(true);
    const damaged = state.players[1].ships.some((ship) => ship.hits > 0);
    expect(damaged).toBe(true);
    expect(state.turn).toBe(0);
  });

  it("repair removes one hit from the worst ship", () => {
    const state = makeState();
    const ship = state.players[0].ships[0];
    if (ship) ship.hits = 1;
    state.players[1].shots["0,0"] = "hit";
    expect(useRepair(state, 0)).toBe(true);
    expect(ship?.hits).toBe(0);
    expect(state.players[1].shots["0,0"]).toBeUndefined();
    expect(state.players[0].money).toBe(90 - COSTS.repair);
  });

  it("EMP disables the enemy", () => {
    const state = makeState();
    expect(useEmp(state, 0)).toBe(true);
    expect(state.players[1].stun).toBe(true);
    expect(state.players[0].money).toBe(90 - COSTS.emp);
  });

  it("only lays mines on legal own cells", () => {
    const state = makeState();
    state.phase = "setup";
    expect(placeMine(state, 0, 4, 4)).toBe(true);
    expect(placeMine(state, 0, 4, 4)).toBe(false);
    expect(state.players[0].mines).toHaveLength(1);
    expect(state.players[0].money).toBe(90 - COSTS.mine);
  });
});

describe("battleship AI", () => {
  it("hunts next to a hit", () => {
    const state = makeState();
    state.players[1].shots["5,5"] = "hit";
    const pick = aiPick(state, 1, createSeededRandom(7));
    expect(pick).not.toBeNull();
    const key = pick ? `${pick[0]},${pick[1]}` : "";
    expect(["4,5", "6,5", "5,4", "5,6"]).toContain(key);
  });

  it("uses checkerboard parity when it has no information", () => {
    const state = makeState();
    const pick = aiPick(state, 1, createSeededRandom(3));
    expect(pick).not.toBeNull();
    if (pick) expect((pick[0] + pick[1]) % 2).toBe(0);
  });

  it("takes one action per call and marks a shot", () => {
    const state = makeState({ aiSkill: 0 });
    state.turn = 1;
    const before = Object.keys(state.players[1].shots).length;
    expect(aiTurn(state, createSeededRandom(11))).toBe(true);
    expect(Object.keys(state.players[1].shots).length).toBe(before + 1);
  });

  it("plays a full battle with weapons to a result", () => {
    const random = createSeededRandom(2024);
    const state = createState({
      level: 50,
      levelName: "Simulation",
      objective: "Sink the enemy fleet",
      aiSkill: 4,
      shotLimit: 0,
      playerMoney: 150,
      aiMoney: 150,
    });
    placeFleetFromSpec(state.players[0], generateFleet(99));
    placeFleetFromSpec(state.players[1], generateFleet(7));
    state.phase = "battle";
    state.turn = random() < 0.5 ? 0 : 1;

    let actions = 0;
    while (state.phase === "battle" && actions < 400) {
      actions += 1;
      if (state.turn === 1) {
        aiTurn(state, random);
        continue;
      }
      const player = state.players[0];
      const roll = random();
      const r = Math.floor(random() * 10);
      const c = Math.floor(random() * 10);
      let acted = false;
      if (roll < 0.12 && player.money >= COSTS.nuclear) acted = useNuclear(state, 0, r, c);
      if (!acted && roll < 0.24 && player.money >= COSTS.aircraft) acted = useAircraft(state, 0, r, c);
      if (!acted && roll < 0.36 && player.money >= COSTS.torpedo) acted = useTorpedo(state, 0, r, c, roll < 0.2);
      if (!acted && roll < 0.48 && player.money >= COSTS.strike) acted = useStrike(state, 0, r, c);
      if (!acted && roll < 0.56 && player.money >= COSTS.radar) acted = useRadar(state, 0, r, c);
      if (!acted && roll < 0.64 && player.money >= COSTS.submarine) acted = useSubmarine(state, 0, random);
      if (!acted && roll < 0.7 && player.money >= COSTS.emp) acted = useEmp(state, 0);
      if (!acted && roll < 0.76 && player.money >= COSTS.repair) acted = useRepair(state, 0);
      if (!acted) {
        const pick = aiPick(state, 0, random);
        if (pick) fire(state, 0, pick[0], pick[1]);
        else passTurn(state, 0);
      }
    }

    expect(state.phase).toBe("over");
    expect(state.winner === 0 || state.winner === 1).toBe(true);
  });
});

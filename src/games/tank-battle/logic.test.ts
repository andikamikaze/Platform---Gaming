import { describe, expect, it } from "vitest";
import {
  BRICK1,
  BRICK2,
  BULLET_RADIUS,
  BUSH,
  CELL,
  COLS,
  EMPTY,
  ICE,
  IDLE_INPUT,
  MAX_HP,
  NO_CHEATS,
  ROWS,
  SPAWNS,
  STEEL,
  TANK_TYPES,
  TANK_RADIUS,
  WATER,
  angleDiff,
  buyWheelItem,
  castRay,
  connected,
  genLevel,
  hintLine,
  idx,
  newGameFromLevel,
  parseLevelMap,
  pathDirs,
  rng,
  spawnEnemy,
  type Terrain,
  updateWorld,
} from "./logic";
import { buildLevel } from "./levels";

function emptyCells(): Terrain[] {
  return new Array<Terrain>(COLS * ROWS).fill(EMPTY);
}

/** Speed of a standard shell, used to launch incoming test bullets. */
const BULLET_SPEED = TANK_TYPES[1]!.bulletSpeed;

function makeState(level = 1, seed = 7) {
  const state = newGameFromLevel(buildLevel(level), rng(seed));
  state.cells = emptyCells();
  state.wave = [];
  state.tanks = [
    {
      x: 1.5 * CELL,
      y: 6.5 * CELL,
      body: 0,
      turret: 0,
      hp: MAX_HP,
      maxHp: MAX_HP,
      alive: true,
      cooldown: 0,
      flash: 0,
      muzzle: 0,
      burnCd: 0,
      ammo: TANK_TYPES[1]!.magazine,
      reloadTimer: 0,
      burstLeft: 0,
      burstTimer: 0,
      kind: 1,
      role: "basic",
      carrier: false,
      shield: 0,
      boost: 0,
      slideX: 0,
      slideY: 0,
      ai: { path: [], think: 0, strafe: 0, strafeDir: 1, patrol: 0, wanderX: -1, wanderY: -1 },
      target: 0,
    },
  ];
  const foe = spawnEnemy(state, 1, 1, 0);
  foe.x = 12.5 * CELL;
  foe.y = 6.5 * CELL;
  foe.shield = 0;
  return state;
}

const frozen = { ...NO_CHEATS, freeze: true };

function tick(state: ReturnType<typeof makeState>, input = IDLE_INPUT, cheats = frozen): void {
  updateWorld(state, 16, input, { cheats, rand: rng(99) });
}

/** Fires once and runs until the shell is gone. */
function shootAndWait(state: ReturnType<typeof makeState>, cheats = frozen): void {
  const me = state.tanks[0]!;
  me.cooldown = 0;
  updateWorld(state, 16, { ...IDLE_INPUT, fire: true }, { cheats, rand: rng(4) });
  let guard = 0;
  while (state.bullets.length > 0 && guard < 300) {
    updateWorld(state, 16, IDLE_INPUT, { cheats, rand: rng(4) });
    guard += 1;
  }
}

describe("tank-battle map parsing", () => {
  it("clears spawn areas and carves a corridor when steel seals the arena", () => {
    const rows = new Array<string>(ROWS).fill("S".repeat(COLS));
    const cells = parseLevelMap(rows);
    expect(cells).toHaveLength(COLS * ROWS);
    for (const spawn of SPAWNS) {
      expect(cells[idx(spawn[0], spawn[1])]).toBe(EMPTY);
    }
    for (let c = 0; c < COLS; c += 1) expect(cells[idx(c, 6)]).toBe(EMPTY);
    expect(cells[idx(8, 0)]).toBe(STEEL);
    expect(connected(cells, SPAWNS[0]!, SPAWNS[1]!)).toBe(true);
  });

  it("keeps the authored tiles when the map is already connected", () => {
    const rows = new Array<string>(ROWS).fill(".".repeat(COLS));
    rows[3] = `${"B".repeat(4)}${".".repeat(COLS - 8)}${"B".repeat(4)}`;
    const cells = parseLevelMap(rows);
    expect(cells[idx(2, 3)]).toBe(BRICK2);
    expect(cells[idx(8, 3)]).toBe(EMPTY);
  });
});

describe("tank-battle generator", () => {
  it("is deterministic and keeps both bases connected", () => {
    const first = genLevel(123);
    const second = genLevel(123);
    expect(first).toEqual(second);
    expect(first.cells).toHaveLength(COLS * ROWS);
    expect(connected(first.cells, SPAWNS[0]!, SPAWNS[1]!)).toBe(true);
    expect(genLevel(124).cells).not.toEqual(first.cells);
  });
});

describe("tank-battle pathing", () => {
  it("finds the shortest path and routes around blocked cells", () => {
    const cells = emptyCells();
    expect(pathDirs(cells, 1, 6, 5, 6, [])).toEqual([1, 1, 1, 1]);

    const blocked = pathDirs(cells, 1, 6, 5, 6, [idx(3, 6)]);
    expect(blocked).not.toBeNull();
    expect(blocked).toHaveLength(6);

    cells[idx(5, 6)] = STEEL;
    expect(pathDirs(cells, 1, 6, 5, 6, [])).toBeNull();
  });
});

describe("tank-battle raycast", () => {
  it("stops on steel, bricks and tanks but flies over water", () => {
    const state = makeState();
    expect(castRay(state, 60, 260, 0, 1200, 0).kind).toBe("tank");

    state.cells[idx(6, 6)] = STEEL;
    expect(castRay(state, 60, 260, 0, 1200, 0).kind).toBe("steel");
    state.cells[idx(6, 6)] = BRICK2;
    expect(castRay(state, 60, 260, 0, 1200, 0).kind).toBe("brick");
    state.cells[idx(6, 6)] = WATER;
    expect(castRay(state, 60, 260, 0, 1200, 0).kind).toBe("tank");
  });
});

describe("tank-battle realtime movement", () => {
  it("drives continuously and turns the hull toward the input", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    const startX = me.x;
    const startY = me.y;
    for (let i = 0; i < 12; i += 1) tick(state, { ...IDLE_INPUT, moveX: 1, moveY: -1 });
    expect(me.x).toBeGreaterThan(startX);
    expect(me.y).toBeLessThan(startY);
    expect(Math.abs(angleDiff(me.body, -Math.PI / 4))).toBeLessThan(0.1);
  });

  it("stops at walls and slides along them", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    state.cells[idx(1, 4)] = STEEL;
    for (let i = 0; i < 60; i += 1) tick(state, { ...IDLE_INPUT, moveY: -1 });
    // The tank's top edge rests against the bottom of the steel tile.
    expect(me.y).toBeGreaterThanOrEqual(5 * CELL + TANK_RADIUS - 0.001);
    expect(me.y).toBeLessThan(6.5 * CELL);

    const before = me.x;
    for (let i = 0; i < 20; i += 1) tick(state, { ...IDLE_INPUT, moveX: -1, moveY: -1 });
    expect(me.x).toBeLessThan(before);
  });

  it("is blocked by water but shells fly over it", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    state.cells[idx(2, 6)] = WATER;
    for (let i = 0; i < 40; i += 1) tick(state, { ...IDLE_INPUT, moveX: 1 });
    expect(me.x).toBeLessThanOrEqual(2 * CELL - TANK_RADIUS + 0.001);

    me.turret = 0;
    shootAndWait(state);
    expect(state.cells[idx(2, 6)]).toBe(WATER);
  });
});

describe("tank-battle shooting", () => {
  it("spawns one shell per cooldown", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    me.turret = 0;
    tick(state, { ...IDLE_INPUT, fire: true });
    expect(state.bullets).toHaveLength(1);
    expect(me.cooldown).toBeGreaterThan(0);
    tick(state, { ...IDLE_INPUT, fire: true });
    expect(state.bullets).toHaveLength(1);
    for (let i = 0; i < 30; i += 1) tick(state);
    tick(state, { ...IDLE_INPUT, fire: true });
    expect(state.bullets.length).toBe(2);
  });

  it("breaches bricks in two hits and stops on steel", () => {
    const state = makeState();
    state.tanks[0]!.turret = 0;
    state.cells[idx(3, 6)] = BRICK2;
    shootAndWait(state);
    expect(state.cells[idx(3, 6)]).toBe(BRICK1);
    shootAndWait(state);
    expect(state.cells[idx(3, 6)]).toBe(EMPTY);
    expect(state.score[0]).toBe(15);

    state.cells[idx(3, 6)] = STEEL;
    shootAndWait(state);
    expect(state.blasts.some((blast) => blast.kind === "steel")).toBe(true);
  });

  it("damages the enemy tank and ends the battle on a kill", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    const foe = state.tanks[1]!;
    foe.x = 5.5 * CELL;
    foe.y = 6.5 * CELL;
    me.turret = 0;
    shootAndWait(state);
    expect(foe.hp).toBe(MAX_HP - 1);
    expect(state.score[0]).toBe(120);

    shootAndWait(state, { ...frozen, onehit: true });
    expect(foe.alive).toBe(false);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
  });

  it("pierces with the laser and hits each tank once", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    me.kind = 6;
    me.turret = 0;
    const first = state.tanks[1]!;
    first.x = 4.5 * CELL;
    first.y = me.y;
    first.hp = 6;
    first.maxHp = 6;
    const second = spawnEnemy(state, 1, 1, 0);
    second.x = 6.5 * CELL;
    second.y = me.y;
    second.hp = 6;
    second.maxHp = 6;
    second.shield = 0;
    shootAndWait(state);
    expect(first.hp).toBe(6 - TANK_TYPES[6]!.damage);
    expect(second.hp).toBe(6 - TANK_TYPES[6]!.damage);
  });

  it("releases burst volleys for burst tanks", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    me.kind = 10; // Vulcan: burst 4
    me.turret = 0;
    me.cooldown = 0;
    updateWorld(state, 16, { ...IDLE_INPUT, fire: true }, { cheats: frozen, rand: rng(3) });
    expect(state.bullets).toHaveLength(1);
    for (let i = 0; i < 20; i += 1) tick(state);
    expect(state.bullets).toHaveLength(4);
  });

  it("detonates splash shells at the end of their short flight", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    me.kind = 11; // Mortar: short fuse, wide blast
    me.turret = 0;
    const foe = state.tanks[1]!;
    // Off the firing line (no direct hit) but inside the blast radius.
    foe.x = 9 * CELL;
    foe.y = 6.5 * CELL + CELL;
    foe.shield = 0;
    const hp = foe.hp;
    shootAndWait(state);
    expect(foe.hp).toBeLessThan(hp);
    expect(state.blasts.some((blast) => blast.radius > 0)).toBe(true);
  });

  it("sprays a continuous flame instead of single fire shells", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    me.kind = 16; // Inferno
    me.turret = 0;
    updateWorld(state, 16, { ...IDLE_INPUT, fire: true }, { cheats: frozen, rand: rng(3) });
    const first = state.bullets.length;
    for (let i = 0; i < 4; i += 1) tick(state, { ...IDLE_INPUT, fire: true });
    expect(first).toBeGreaterThan(0);
    expect(state.bullets.length).toBeGreaterThan(first);
    expect(state.bullets.every((bullet) => bullet.kind === "flame")).toBe(true);
  });

  it("caps flame damage per tank with a burn cooldown", () => {
    const state = makeState();
    const foe = state.tanks[1]!;
    foe.x = 4.5 * CELL;
    foe.y = 6.5 * CELL;
    foe.shield = 0;
    const hp = foe.hp;
    const flame = (): void => {
      state.bullets.push({
        id: 500 + state.bullets.length,
        x: foe.x - 30,
        y: foe.y,
        vx: 400,
        vy: 0,
        owner: 0,
        life: 1,
        kind: "flame",
        tier: 16,
        damage: 1,
        pierce: 0,
        splash: 0,
        radius: 3,
        struck: [],
      });
    };
    flame();
    flame();
    for (let i = 0; i < 6; i += 1) tick(state);
    expect(foe.hp).toBe(hp - 1);
  });

  it("scales the magazine from 5 to 100 with the tank tier", () => {
    expect(TANK_TYPES[0]!.magazine).toBe(5);
    expect(TANK_TYPES[TANK_TYPES.length - 1]!.magazine).toBe(100);
    for (let i = 1; i < TANK_TYPES.length; i += 1) {
      expect(TANK_TYPES[i]!.magazine).toBeGreaterThanOrEqual(TANK_TYPES[i - 1]!.magazine);
    }
  });

  it("spends ammo per volley and reloads when the magazine is empty", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    me.kind = 0; // Scout: 5 rounds
    me.ammo = 2;
    me.turret = 0;
    const fireOnce = (): void => {
      me.cooldown = 0;
      tick(state, { ...IDLE_INPUT, fire: true });
    };
    fireOnce();
    expect(me.ammo).toBe(1);
    fireOnce();
    expect(me.ammo).toBe(0);
    expect(me.reloadTimer).toBeGreaterThan(0);

    const shells = state.bullets.length;
    fireOnce();
    expect(state.bullets).toHaveLength(shells);

    for (let i = 0; i < 120; i += 1) tick(state);
    expect(me.reloadTimer).toBe(0);
    expect(me.ammo).toBe(TANK_TYPES[0]!.magazine);
  });

  it("spends one round for a whole burst volley", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    me.kind = 10; // Vulcan, burst 4
    me.ammo = 50;
    me.cooldown = 0;
    tick(state, { ...IDLE_INPUT, fire: true });
    expect(me.ammo).toBe(49);
    for (let i = 0; i < 20; i += 1) tick(state);
    expect(me.ammo).toBe(49);
  });

  it("gives every tank a distinct weapon profile", () => {
    const profiles = TANK_TYPES.map((type) =>
      JSON.stringify([
        type.kind,
        type.shots,
        type.spread,
        type.burst,
        type.burstGap,
        type.life,
        type.damage,
        type.bulletSpeed,
        type.pierce,
        type.splash,
      ]),
    );
    expect(new Set(profiles).size).toBe(TANK_TYPES.length);
  });

  it("absorbs enemy shells in god mode and with a shield", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    const incoming = (): void => {
      state.bullets.push({
        id: 99,
        x: me.x + TANK_RADIUS + BULLET_RADIUS + 2,
        y: me.y,
        vx: -BULLET_SPEED,
        vy: 0,
        owner: 1,
        life: 1,
        kind: "shell",
        damage: 1,
        pierce: 0,
        splash: 0,
        radius: 3,
        struck: [],
      tier: 0,
      });
    };
    incoming();
    tick(state, IDLE_INPUT, { ...frozen, god: true });
    expect(me.hp).toBe(MAX_HP);
    expect(state.bullets).toHaveLength(0);

    me.shield = 5000;
    incoming();
    tick(state, IDLE_INPUT, frozen);
    expect(me.hp).toBe(MAX_HP);

    me.shield = 0;
    incoming();
    tick(state, IDLE_INPUT, frozen);
    expect(me.hp).toBe(MAX_HP - 1);
  });
});

describe("tank-battle power-ups and base", () => {
  it("upgrades the tank tier with a star pickup", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    state.pickups.push({ id: 1, kind: "star", x: me.x, y: me.y, life: 5 });
    tick(state);
    expect(me.kind).toBe(2);
    expect(me.maxHp).toBe(TANK_TYPES[2]!.hp);
    expect(state.pickups).toHaveLength(0);
  });

  it("loses the base after enough shell hits", () => {
    const state = makeState();
    const base = state.base;
    const hit = (): void => {
      state.bullets.push({
        id: 900,
        x: base.x,
        y: base.y - 40,
        vx: 0,
        vy: BULLET_SPEED,
        owner: 1,
        life: 1,
        kind: "shell",
        damage: 1,
        pierce: 0,
        splash: 0,
        radius: 3,
        struck: [],
      tier: 0,
      });
      for (let i = 0; i < 20 && state.bullets.length > 0; i += 1) tick(state);
    };
    hit();
    expect(base.hp).toBe(base.maxHp - 1);
    for (let i = 1; i < base.maxHp; i += 1) hit();
    expect(base.hp).toBe(0);
    expect(base.alive).toBe(false);
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(1);
  });

  it("costs a life, then respawns in the same tank with a shield", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    me.kind = 5;
    me.maxHp = TANK_TYPES[5]!.hp;
    me.hp = 1;
    state.bullets.push({
      id: 901,
      x: me.x + TANK_RADIUS + BULLET_RADIUS + 2,
      y: me.y,
      vx: -BULLET_SPEED,
      vy: 0,
      owner: 1,
      life: 1,
      kind: "shell",
      damage: 1,
      pierce: 0,
      splash: 0,
      radius: 3,
      struck: [],
      tier: 0,
    });
    tick(state);
    expect(state.lives).toBe(2);
    expect(state.tanks[0]!.alive).toBe(false);
    expect(state.phase).toBe("playing");

    for (let i = 0; i < 80; i += 1) tick(state);
    expect(state.tanks[0]!.alive).toBe(true);
    expect(state.tanks[0]!.shield).toBeGreaterThan(0);
    // A destroyed tank must not fall back to the default tier.
    expect(state.tanks[0]!.kind).toBe(5);
    expect(state.tanks[0]!.maxHp).toBe(TANK_TYPES[5]!.hp);
  });
});

describe("tank-battle arcade extras", () => {
  it("drives through bush and slides on ice", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    state.cells[idx(2, 6)] = BUSH;
    for (let i = 0; i < 10; i += 1) tick(state, { ...IDLE_INPUT, moveX: 1 });
    expect(me.x).toBeGreaterThan(2 * CELL - TANK_RADIUS);
    me.turret = 0;
    shootAndWait(state);
    expect(state.cells[idx(2, 6)]).toBe(BUSH);

    // Ice has no grip: the hull keeps sliding after the stick is released.
    const iceState = makeState();
    const iceTank = iceState.tanks[0]!;
    for (let r = 5; r <= 8; r += 1) {
      for (let c = 0; c <= 8; c += 1) iceState.cells[idx(c, r)] = ICE;
    }
    for (let i = 0; i < 20; i += 1) tick(iceState, { ...IDLE_INPUT, moveX: 1 });
    const slidTo = iceTank.x;
    tick(iceState, IDLE_INPUT);
    expect(iceTank.x).toBeGreaterThan(slidTo);
  });

  it("applies enemy archetype stats", () => {
    const state = makeState();
    const armor = spawnEnemy(state, 1, 0, 0, "armor");
    const fast = spawnEnemy(state, 1, 0, 0, "fast");
    const plain = spawnEnemy(state, 1, 0, 0, "basic");
    expect(armor.maxHp).toBeGreaterThan(plain.maxHp);
    expect(fast.maxHp).toBeLessThan(plain.maxHp);
  });

  it("always drops a power-up when a carrier dies", () => {
    const state = makeState();
    const foe = state.tanks[1]!;
    foe.x = 5.5 * CELL;
    foe.y = 6.5 * CELL;
    foe.carrier = true;
    state.tanks[0]!.turret = 0;
    shootAndWait(state, { ...frozen, onehit: true });
    expect(state.pickups.length).toBeGreaterThan(0);
    expect(state.combo).toBe(1);
    expect(state.popups.length).toBeGreaterThan(0);
  });

  it("grants an extra life at each score threshold", () => {
    const state = makeState();
    state.score = [5000, 0];
    const lives = state.lives;
    tick(state);
    expect(state.lives).toBe(lives + 1);
    expect(state.lifeScore).toBe(10000);
  });

  it("pays coins for enemy kills and spends them on the wheel", () => {
    const state = makeState();
    const foe = state.tanks[1]!;
    foe.x = 5.5 * CELL;
    foe.y = 6.5 * CELL;
    state.tanks[0]!.turret = 0;
    const before = state.coins;
    shootAndWait(state, { ...frozen, onehit: true });
    expect(state.coins).toBeGreaterThan(before);

    state.coins = 5;
    expect(buyWheelItem(state, "shield")).toBe(true);
    expect(state.coins).toBe(3);
    expect(state.tanks[0]!.shield).toBeGreaterThan(0);
    expect(buyWheelItem(state, "life")).toBe(false);
    expect(buyWheelItem(state, "repair")).toBe(true);
    expect(state.coins).toBe(0);
  });

  it("boosts speed from a pickup", () => {
    const state = makeState();
    const me = state.tanks[0]!;
    state.pickups.push({ id: 5, kind: "speed", x: me.x, y: me.y, life: 5 });
    tick(state);
    expect(me.boost).toBeGreaterThan(0);

    // Same input and time: the boosted tank covers more ground.
    const normal = makeState();
    const boosted = makeState();
    boosted.tanks[0]!.boost = 6000;
    for (let i = 0; i < 10; i += 1) {
      tick(normal, { ...IDLE_INPUT, moveX: 1 });
      tick(boosted, { ...IDLE_INPUT, moveX: 1 });
    }
    expect(boosted.tanks[0]!.x).toBeGreaterThan(normal.tanks[0]!.x);
  });

  it("never lets enemy shells hurt other enemies", () => {
    const state = makeState();
    const first = state.tanks[1]!;
    first.x = 5.5 * CELL;
    first.y = 6.5 * CELL;
    const mate = spawnEnemy(state, 1, 1, 0);
    mate.x = 7.5 * CELL;
    mate.y = 6.5 * CELL;
    mate.shield = 0;
    state.bullets.push({
      id: 77,
      x: mate.x - 40,
      y: mate.y,
      vx: BULLET_SPEED,
      vy: 0,
      owner: state.tanks.indexOf(first),
      life: 1,
      kind: "shell",
      damage: 1,
      pierce: 0,
      splash: 0,
      radius: 3,
      struck: [],
      tier: 0,
    });
    for (let i = 0; i < 12 && state.bullets.length > 0; i += 1) tick(state);
    expect(mate.hp).toBe(mate.maxHp);
  });
});

describe("tank-battle waves", () => {
  it("spawns up to the active cap and clears the level when the wave is gone", () => {
    const state = makeState(20);
    state.wave = [0, 0, 0, 0];
    for (let i = 0; i < 3; i += 1) {
      state.spawnTimer = 0;
      updateWorld(state, 16, IDLE_INPUT, { cheats: frozen, rand: rng(i + 1) });
    }
    expect(state.tanks.filter((tank, i) => i > 0 && tank.alive)).toHaveLength(3);
    state.spawnTimer = 0;
    updateWorld(state, 16, IDLE_INPUT, { cheats: frozen, rand: rng(9) });
    expect(state.tanks).toHaveLength(4);

    for (let i = 1; i < state.tanks.length; i += 1) state.tanks[i]!.alive = false;
    state.wave = [];
    updateWorld(state, 16, IDLE_INPUT, { cheats: frozen, rand: rng(10) });
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(0);
  });

  it("spreads enemy spawns around the arena", () => {
    const state = makeState(20);
    state.wave = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 6; i += 1) {
      state.spawnTimer = 0;
      updateWorld(state, 16, IDLE_INPUT, { cheats: frozen, rand: rng(31 + i) });
    }
    const seen = new Set<string>();
    for (let i = 1; i < state.tanks.length; i += 1) {
      const tank = state.tanks[i]!;
      if (tank.alive) seen.add(`${Math.floor(tank.x / CELL)},${Math.floor(tank.y / CELL)}`);
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  it("avoids spawns close to the objective while far ones exist", () => {
    const state = makeState(20);
    const me = state.tanks[0]!;
    me.x = 13.5 * CELL;
    me.y = 3 * CELL;
    state.wave = [0, 0, 0, 0, 0, 0, 0, 0];
    const used: Array<[number, number]> = [];
    for (let i = 0; i < 8; i += 1) {
      state.spawnTimer = 0;
      updateWorld(state, 16, IDLE_INPUT, { cheats: frozen, rand: rng(100 + i) });
      const last = state.tanks[state.tanks.length - 1];
      if (last && last !== me) {
        used.push([last.x, last.y]);
        last.alive = false;
      }
    }
    expect(used).toHaveLength(8);
    for (const [x, y] of used) {
      expect(Math.hypot(x - me.x, y - me.y)).toBeGreaterThanOrEqual(CELL * 5);
    }
  });

  it("lets the enemy wave finish an idle player", () => {
    const state = newGameFromLevel(buildLevel(1), rng(42));
    const rand = rng(1234);
    let guard = 0;
    while (state.phase === "playing" && guard < 9000) {
      updateWorld(state, 16, IDLE_INPUT, { rand });
      guard += 1;
    }
    expect(state.phase).toBe("over");
    expect(state.winner).toBe(1);
  });

  it("is winnable: a competent autoplayer clears level 1", () => {
    const state = newGameFromLevel(buildLevel(1), rng(42));
    const rand = rng(777);
    const previous = new Map<number, { x: number; y: number }>();
    let guard = 0;
    while (state.phase === "playing" && guard < 12000) {
      const me = state.tanks[0];
      let moveX = 0;
      let moveY = 0;
      let aim: number | null = null;
      let fire = false;
      if (me?.alive) {
        let foeIndex = -1;
        let foe: (typeof state.tanks)[number] | undefined;
        let best = Infinity;
        for (let i = 1; i < state.tanks.length; i += 1) {
          const tank = state.tanks[i];
          if (!tank?.alive) continue;
          const distance = Math.hypot(tank.x - me.x, tank.y - me.y);
          if (distance < best) {
            best = distance;
            foe = tank;
            foeIndex = i;
          }
        }
        if (foe) {
          // Lead the shot with the enemy's estimated velocity.
          const last = previous.get(foeIndex);
          const vx = last ? (foe.x - last.x) / 0.016 : 0;
          const vy = last ? (foe.y - last.y) / 0.016 : 0;
          const flight = best / (TANK_TYPES[me.kind]?.bulletSpeed ?? 400);
          aim = Math.atan2(foe.y + vy * flight - me.y, foe.x + vx * flight - me.x);
          fire = true;
          const approach = Math.atan2(foe.y - me.y, foe.x - me.x);
          const stride = best < 170 ? -1 : best > 240 ? 1 : 0;
          moveX = Math.cos(approach) * stride;
          moveY = Math.sin(approach) * stride;
        }
        for (const tank of state.tanks) {
          if (!tank?.alive) continue;
          previous.set(state.tanks.indexOf(tank), { x: tank.x, y: tank.y });
        }
        // Sidestep incoming enemy shells.
        for (const bullet of state.bullets) {
          if (bullet.owner === 0) continue;
          const relX = me.x - bullet.x;
          const relY = me.y - bullet.y;
          const distance = Math.hypot(relX, relY);
          if (distance > 170 || distance < 0.001) continue;
          const speed = Math.hypot(bullet.vx, bullet.vy) || 1;
          const toward = (relX * bullet.vx + relY * bullet.vy) / (distance * speed);
          if (toward <= 0.5) continue;
          const side = relX * (-bullet.vy / speed) + relY * (bullet.vx / speed) >= 0 ? 1 : -1;
          moveX += (-bullet.vy / speed) * side * 2;
          moveY += (bullet.vx / speed) * side * 2;
        }
      }
      updateWorld(state, 16, { moveX, moveY, aim, rotate: 0, fire }, { rand });
      guard += 1;
    }
    const summary = JSON.stringify({
      won: state.winner,
      lives: state.lives,
      base: state.base.hp,
      hp: state.tanks[0]?.hp,
      kills: state.kills,
    });
    expect(state.phase, summary).toBe("over");
    expect(state.winner, summary).toBe(0);
  });
});

describe("tank-battle hint", () => {
  it("coaches through base danger and end states", () => {
    const state = makeState();
    expect(hintLine(state, 0)).toContain("Drive");
    state.base.hp = 1;
    expect(hintLine(state, 0)).toContain("Base critical");
    state.phase = "over";
    state.winner = 0;
    expect(hintLine(state, 0)).toContain("Level clear");
  });
});

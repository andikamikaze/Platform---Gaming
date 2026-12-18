import { describe, expect, it } from "vitest";
import {
  EMPTY_INPUT,
  FULL_CITY,
  HEAT,
  POI_DEFS,
  VEHICLES,
  WH,
  WW,
  addHeat,
  buyItem,
  copCount,
  damagePlayer,
  doUse,
  driveVehicle,
  exportRun,
  fareCalc,
  fire,
  genCity,
  hudSnapshot,
  importRun,
  makeVehicle,
  missionForLevel,
  mulberry32,
  newGame,
  pickZoom,
  raceReward,
  respawn,
  runCheatAction,
  sidePoints,
  solid,
  spawnTraffic,
  startMission,
  stepGame,
  swapWeapon,
  tileAt,
  toggleCheat,
  updatePlayer,
  useMedkit,
  wantedFromHeat,
} from "./logic";
import type { GtaState } from "./logic";
import { levelDataFor } from "./levels";

function game(seed = 42, done = 0): GtaState {
  return newGame(seed, done, genCity(FULL_CITY));
}

describe("gta rules", () => {
  it("maps heat to wanted stars and cop pressure", () => {
    expect(wantedFromHeat(0)).toBe(0);
    expect(wantedFromHeat(9.9)).toBe(0);
    expect(wantedFromHeat(10)).toBe(1);
    expect(wantedFromHeat(25)).toBe(2);
    expect(wantedFromHeat(50)).toBe(3);
    expect(wantedFromHeat(75)).toBe(4);
    expect(wantedFromHeat(100)).toBe(5);
    expect(wantedFromHeat(130)).toBe(5);
    expect(copCount(0)).toBe(0);
    expect(copCount(5)).toBe(8);
    expect(copCount(99)).toBe(8);
  });

  it("keeps the legacy economy helpers", () => {
    expect(fareCalc(0)).toBe(40);
    expect(fareCalc(250)).toBe(50);
    expect(fareCalc(10000)).toBe(220);
    expect(raceReward(1)).toBe(450);
    expect(raceReward(2)).toBe(150);
    expect(raceReward(3)).toBe(60);
    expect(raceReward(9)).toBe(60);
  });

  it("builds the same organic city every time", () => {
    const a = genCity(FULL_CITY);
    const b = genCity(FULL_CITY);
    expect(a.buildings.length).toBe(b.buildings.length);
    expect(a.roads.length).toBe(b.roads.length);
    expect(a.props.length).toBeGreaterThan(0);
    expect(Array.from(a.cells)).toEqual(Array.from(b.cells));
    expect(Object.keys(a.pois)).toHaveLength(Object.keys(POI_DEFS).length);
    expect(tileAt(a, -1, 0)).toBe(2);
    expect(tileAt(a, 0, -1)).toBe(2);
    const building = [...a.buildings].sort((l, r) => r.w * r.h - l.w * l.h)[0];
    if (!building) throw new Error("city has no buildings");
    expect(solid(a, building.x + building.w / 2, building.y + building.h / 2)).toBe(true);
    const street = a.nodes.find((node) => !solid(a, node.x, node.y));
    if (!street) throw new Error("city has no walkable node");
    expect(solid(a, street.x, street.y)).toBe(false);
    expect(a.cells.includes(4)).toBe(true);
    // Every shop doorstep is reachable, never inside a wall or water.
    for (const poi of Object.values(a.pois)) {
      expect(solid(a, poi.dx, poi.dy), poi.label).toBe(false);
    }
  });

  it("brakes harder with the handbrake", () => {
    const st = game(41);
    const spec = VEHICLES[0];
    if (!spec) throw new Error("missing sedan");
    const car = makeVehicle(st, spec, 600, 600, 0);
    st.car = car;
    car.spd = 200;
    updatePlayer(st, 0.1, EMPTY_INPUT);
    const coast = Math.abs(car.spd);
    car.spd = 200;
    updatePlayer(st, 0.1, { ...EMPTY_INPUT, fire: true });
    expect(Math.abs(car.spd)).toBeLessThan(coast);
  });

  it("spawns traffic on the streets", () => {
    const st = game(53);
    const before = st.vehs.filter((v) => v.ai === "traffic").length;
    spawnTraffic(st);
    expect(st.vehs.filter((v) => v.ai === "traffic").length).toBeGreaterThan(before);
  });

  it("never leaves a driven car inside a wall", () => {
    const st = game(52);
    st.npcs = [];
    const spec = VEHICLES[0];
    if (!spec) throw new Error("missing sedan");
    const node = st.city.nodes.find((n) => !solid(st.city, n.x, n.y));
    if (!node) throw new Error("city has no road");
    const car = makeVehicle(st, spec, node.x, node.y, 0);
    st.car = car;
    st.vehs = [car];
    for (let i = 0; i < 180; i += 1) driveVehicle(st, car, 1, 0, 1 / 60);
    expect(solid(st.city, car.x, car.y)).toBe(false);
    expect(Number.isFinite(car.x)).toBe(true);
    expect(Number.isFinite(car.y)).toBe(true);
  });

  it("produces deterministic random sequences", () => {
    const first = mulberry32(7);
    const second = mulberry32(7);
    const other = mulberry32(8);
    const a = [first(), first(), first()];
    expect(a).toEqual([second(), second(), second()]);
    expect(a).not.toEqual([other(), other(), other()]);
  });

  it("keeps the camera zoom stable around the threshold", () => {
    // The first pick uses the nearest whole step.
    expect(pickZoom(1.86, null)).toBe(2);
    expect(pickZoom(0.8, null)).toBe(1);
    // Hysteresis: a small change must not flip an existing choice.
    expect(pickZoom(1.94, 2)).toBe(2);
    expect(pickZoom(1.46, 2)).toBe(2);
    expect(pickZoom(1.86, 1)).toBe(2);
    expect(pickZoom(1.55, 1)).toBe(1);
    // Clearly past the midpoint switches.
    expect(pickZoom(1.4, 2)).toBe(1);
    expect(pickZoom(1.6, 1)).toBe(2);
    expect(pickZoom(5, 1)).toBe(2);
    expect(pickZoom(0.2, 2)).toBe(1);
  });

  it("creates a deterministic run for a seed", () => {
    const a = game(1234);
    const b = game(1234);
    expect(a.px).toBe(b.px);
    expect(a.py).toBe(b.py);
    expect(a.rs).toBe(b.rs);
    expect(a.vehs.length).toBe(b.vehs.length);
    expect(a.npcs.length).toBe(b.npcs.length);
    expect(a.pickups.length).toBe(b.pickups.length);
  });

  it("starts the player at the airport", () => {
    const st = game(61);
    expect(Math.hypot(st.px - st.city.airport.x, st.py - st.city.airport.y)).toBeLessThan(900);
    expect(solid(st.city, st.px, st.py)).toBe(false);
  });

  it("moves the player on foot and respects the map bounds", () => {
    const st = game(7);
    st.npcs = [];
    st.vehs = [];
    st.bullets = [];
    const spot = st.city.nodes.find(
      (node) => !solid(st.city, node.x, node.y) && !solid(st.city, node.x + 40, node.y),
    );
    if (!spot) throw new Error("city has no open street");
    st.px = spot.x;
    st.py = spot.y;
    const x0 = st.px;
    for (let i = 0; i < 10; i += 1) stepGame(st, 0.05, { ...EMPTY_INPUT, right: true });
    expect(st.px).toBeGreaterThan(x0);
    expect(st.px).toBeLessThanOrEqual(WW - 12);
    expect(st.py).toBeGreaterThanOrEqual(12);
    expect(st.py).toBeLessThanOrEqual(WH - 12);
  });

  it("enters and exits the nearest car with the use key", () => {
    const st = game(11);
    st.npcs = [];
    const vehicle = st.vehs[0];
    if (!vehicle) throw new Error("missing parked car");
    st.px = vehicle.x + 10;
    st.py = vehicle.y;
    expect(doUse(st)).toBeNull();
    expect(st.car).toBe(vehicle);
    doUse(st);
    expect(st.car).toBeNull();
  });

  it("tracks heat unless the no-heat cheat is on", () => {
    const st = game(3);
    st.heat = 0;
    addHeat(st, HEAT.shot);
    expect(st.heat).toBe(HEAT.shot);
    st.cheats.noHeat = true;
    addHeat(st, 100);
    expect(st.heat).toBe(HEAT.shot);
  });

  it("fires the equipped weapon and spends ammo", () => {
    const st = game(5);
    st.vehs = [];
    st.npcs = [];
    st.dirX = 1;
    st.dirY = 0;
    st.cur = 1;
    st.ammo["pistol"] = 10;
    st.fireCd = 0;
    fire(st);
    expect(st.ammo["pistol"]).toBe(9);
    expect(st.bullets).toHaveLength(1);
  });

  it("completes a kill mission and advances the campaign", () => {
    const st = game(21);
    startMission(st, missionForLevel(levelDataFor(4)));
    expect(st.mission).not.toBeNull();
    if (st.mission) st.mission.killed = 4;
    stepGame(st, 0.05, EMPTY_INPUT);
    expect(st.mission).toBeNull();
    expect(st.done).toBe(1);
    expect(st.money).toBeGreaterThan(300);
    expect(st.events.some((event) => event.type === "mission-complete")).toBe(true);
  });

  it("completes a goto mission at the bar", () => {
    const st = game(22);
    startMission(st, missionForLevel(levelDataFor(1)));
    const bar = st.city.pois["bar"];
    if (!bar) throw new Error("missing bar");
    st.px = bar.dx;
    st.py = bar.dy;
    stepGame(st, 0.05, EMPTY_INPUT);
    expect(st.done).toBe(1);
    expect(st.events.some((event) => event.type === "mission-complete")).toBe(true);
  });

  it("holds a robbery step and then raises heat", () => {
    const st = game(23);
    st.cheats.noCops = true;
    startMission(st, missionForLevel(levelDataFor(6)));
    const bank = st.city.pois["bank"];
    if (!bank) throw new Error("missing bank");
    st.px = bank.dx;
    st.py = bank.dy;
    for (let i = 0; i < 140; i += 1) stepGame(st, 0.05, EMPTY_INPUT);
    expect(st.mission?.si).toBe(1);
    expect(st.heat).toBeGreaterThan(0);
  });

  it("sells shop items for cash", () => {
    const st = game(31);
    st.money = 10000;
    st.medkits = 1;
    const med = buyItem(st, "mart", "medkit");
    expect(med.ok).toBe(true);
    expect(st.medkits).toBe(2);
    expect(st.money).toBe(9850);
    const gun = buyItem(st, "ammo", "shotgun");
    expect(gun.ok).toBe(true);
    expect(st.weapons).toContain("shotgun");
    expect(st.ammo["shotgun"]).toBe(16);
    expect(st.money).toBe(9250);
  });

  it("round-trips the legacy save payload", () => {
    const st = game(32);
    st.money = 777;
    st.kills = 5;
    const saved = exportRun(st);
    st.money = 1;
    st.kills = 0;
    expect(importRun(st, saved)).toBe(true);
    expect(st.money).toBe(777);
    expect(st.kills).toBe(5);
    expect(importRun(st, "not json")).toBe(false);
  });

  it("renders the HUD snapshot", () => {
    const st = game(33);
    let hud = hudSnapshot(st, null);
    expect(hud.level).toBe("1/100");
    expect(hud.cash).toBe("$300");
    expect(hud.wanted).toBe("\u2606\u2606\u2606\u2606\u2606");
    expect(hud.best).toBe("\u2013");
    st.heat = 50;
    hud = hudSnapshot(st, 12.5);
    expect(hud.wanted).toBe("\u2605\u2605\u2605\u2606\u2606");
    expect(hud.best).toBe("12.5s");
    st.done = 100;
    expect(hudSnapshot(st, null).level).toBe("E1");
  });

  it("respawns with a ten percent cash cut", () => {
    const st = game(34);
    st.money = 1000;
    st.down = true;
    st.hp = 0;
    respawn(st);
    expect(st.down).toBe(false);
    expect(st.hp).toBe(100);
    expect(st.money).toBe(900);
  });

  it("applies cheat toggles and quick actions", () => {
    const st = game(35);
    toggleCheat(st, "god");
    st.hp = 50;
    damagePlayer(st, 999);
    expect(st.hp).toBe(50);
    runCheatAction(st, "cash");
    expect(st.money).toBe(1300);
    runCheatAction(st, "heal");
    expect(st.hp).toBe(100);
    expect(st.armor).toBe(120);
  });

  it("uses medkits and cycles owned weapons", () => {
    const st = game(36);
    st.hp = 40;
    st.medkits = 1;
    expect(useMedkit(st)).toBe(true);
    expect(st.hp).toBe(100);
    expect(st.medkits).toBe(0);
    expect(useMedkit(st)).toBe(false);

    st.weapons = ["fist", "pistol", "shotgun"];
    st.cur = 1;
    swapWeapon(st);
    expect(st.cur).toBe(2);
    swapWeapon(st);
    expect(st.cur).toBe(0);
  });

  it("keeps side job points inside the map", () => {
    const points = sidePoints(genCity());
    for (const point of Object.values(points)) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(WW);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(WH);
    }
  });

  it("simulates campaign levels without invalid state", () => {
    for (const index of [1, 2, 4, 6, 10, 50, 100, 101, 500]) {
      const st = newGame(1000 + index, index - 1);
      startMission(st, missionForLevel(levelDataFor(index)));
      for (let step = 0; step < 200; step += 1) stepGame(st, 0.05, EMPTY_INPUT);
      expect(Number.isFinite(st.px), `level ${index} px`).toBe(true);
      expect(Number.isFinite(st.py), `level ${index} py`).toBe(true);
      expect(Number.isFinite(st.hp), `level ${index} hp`).toBe(true);
      expect(st.hp, `level ${index} hp >= 0`).toBeGreaterThanOrEqual(0);
      for (const vehicle of st.vehs) {
        expect(Number.isFinite(vehicle.x), `level ${index} vehicle x`).toBe(true);
        expect(Number.isFinite(vehicle.y), `level ${index} vehicle y`).toBe(true);
      }
      for (const npc of st.npcs) {
        expect(Number.isFinite(npc.x), `level ${index} npc x`).toBe(true);
        expect(Number.isFinite(npc.hp), `level ${index} npc hp`).toBe(true);
      }
      for (const bullet of st.bullets) {
        expect(Number.isFinite(bullet.x), `level ${index} bullet x`).toBe(true);
      }
    }
  });
});

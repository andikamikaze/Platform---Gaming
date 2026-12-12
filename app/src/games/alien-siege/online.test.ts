import { describe, expect, it, vi } from "vitest";
import { createTestMesh } from "../../core/rooms/testing-mesh";
import { DEFS, TS, canPlaceBuilding } from "./logic";
import {
  AlienSiegeOnline,
  type AlienOnlineState,
  applyOnlineAction,
  createOnlineState,
  deserializeOnlineState,
  isPlayerAction,
  serializeOnlineState,
  stepOnline,
} from "./online";
import { AlienSiegeSession } from "./session";

function spotFor(state: AlienOnlineState, id: string): { ox: number; oy: number } | null {
  const S = state.game;
  const hq = S.ents.find((e) => e.t === "hq");
  const def = DEFS[id];
  if (!hq || !def) return null;
  for (let radius = 2; radius <= 6; radius += 1) {
    for (let oy = -radius; oy <= radius; oy += 1) {
      for (let ox = -radius; ox <= radius; ox += 1) {
        const bx = Math.floor(hq.x / TS) + ox;
        const by = Math.floor(hq.y / TS) + oy;
        if (canPlaceBuilding(S, def, bx, by, 0)) return { ox: bx, oy: by };
      }
    }
  }
  return null;
}

describe("alien-siege online state", () => {
  it("creates the same seeded room state for the same level", () => {
    expect(serializeOnlineState(createOnlineState(1))).toBe(serializeOnlineState(createOnlineState(1)));
    expect(serializeOnlineState(createOnlineState(2))).not.toBe(serializeOnlineState(createOnlineState(1)));
  });

  it("never falls back to Math.random", () => {
    const spy = vi.spyOn(Math, "random").mockImplementation(() => {
      throw new Error("Math.random is not allowed in online play");
    });
    try {
      const state = createOnlineState(1);
      for (let tick = 0; tick < 90; tick += 1) {
        stepOnline(state, [{ seat: tick % 2 === 0 ? 0 : 1, input: { t: "ping", x: tick, y: tick } }], 16);
      }
      expect(state.game.tick).toBeGreaterThan(0);
    } finally {
      spy.mockRestore();
    }
  });

  it("applies a guest build action to the shared colony", () => {
    const state = createOnlineState(1);
    const spot = spotFor(state, "pg");
    expect(spot).not.toBeNull();
    const credits = state.game.res[0]!.c;

    expect(applyOnlineAction(state, 1, { t: "build", k: "pg", x: spot!.ox, y: spot!.oy })).toBe(true);

    const generator = state.game.ents.find((e) => e.t === "pg");
    expect(generator).toBeDefined();
    expect(generator?.o).toBe(1);
    expect(state.game.res[0]!.c).toBe(credits - (DEFS.pg!.c.c ?? 0));
  });

  it("rejects cheat actions, unknown seats and malformed actions", () => {
    const state = createOnlineState(1);
    const metal = state.game.res[0]!.m;

    expect(applyOnlineAction(state, 0, { t: "cheat", c: "res" })).toBe(false);
    expect(applyOnlineAction(state, 9, { t: "ping", x: 1, y: 1 })).toBe(false);
    expect(applyOnlineAction(state, 0, { t: "order", ids: 5 })).toBe(false);
    expect(applyOnlineAction(state, 0, null)).toBe(false);

    expect(state.game.res[0]!.m).toBe(metal);
    expect(state.game.cheated).toBe(0);
  });

  it("validates wire actions", () => {
    expect(isPlayerAction({ t: "chat", m: 0 })).toBe(true);
    expect(isPlayerAction({ t: "order", ids: [1, 2], o: { k: "move", x: 10, y: 20 } })).toBe(true);
    expect(isPlayerAction({ t: "cheat", c: "res" })).toBe(false);
    expect(isPlayerAction({ t: "order", ids: [1, "x"] })).toBe(false);
    expect(isPlayerAction({ t: "ping", x: Number.NaN })).toBe(false);
    expect(isPlayerAction(null)).toBe(false);
  });

  it("advances the simulation only on whole 1/30 s steps", () => {
    const state = createOnlineState(1);
    stepOnline(state, [], 16);
    stepOnline(state, [], 16);
    expect(state.game.tick).toBe(0);
    stepOnline(state, [], 16);
    expect(state.game.tick).toBe(1);
  });

  it("clamps dt and ignores non-positive ticks", () => {
    const capped = createOnlineState(1);
    const half = createOnlineState(1);
    stepOnline(capped, [], 1000);
    stepOnline(half, [], 50);
    expect(capped.game.tick).toBe(half.game.tick);
    expect(capped.accMs).toBeCloseTo(half.accMs);

    const tick = capped.game.tick;
    const acc = capped.accMs;
    stepOnline(capped, [], 0);
    stepOnline(capped, [], -16);
    stepOnline(capped, [], Number.NaN);
    expect(capped.game.tick).toBe(tick);
    expect(capped.accMs).toBe(acc);
  });

  it("freezes an over match and drops late actions", () => {
    const state = createOnlineState(1);
    state.game.over = "win";
    const tick = state.game.tick;
    const message = state.game.msg.id;

    stepOnline(state, [{ seat: 0, input: { t: "chat", m: 0 } }], 16);

    expect(state.game.tick).toBe(tick);
    expect(state.game.msg.id).toBe(message);
    expect(state.accMs).toBe(0);
  });

  it("round-trips snapshots and rebuilds derived state", () => {
    const state = createOnlineState(1);
    stepOnline(state, [{ seat: 0, input: { t: "chat", m: 0 } }], 48);

    const wire = serializeOnlineState(state);
    expect(typeof wire).toBe("string");
    const copy = deserializeOnlineState(wire);

    expect(serializeOnlineState(copy)).toBe(wire);
    expect(Array.from(copy.game.map.t)).toEqual(Array.from(state.game.map.t));
    expect(Array.from(copy.game.cdist)).toEqual(Array.from(state.game.cdist));
    expect(Array.from(copy.game.occ)).toEqual(Array.from(state.game.occ));
    expect(copy.game.byid.size).toBe(state.game.byid.size);
    expect(copy.game.hum.length).toBe(state.game.hum.length);
    expect(copy.game.ali.length).toBe(state.game.ali.length);
    expect(copy.game.kids.size).toBe(state.game.kids.size);

    const entity = copy.game.ents[0]!;
    const hp = entity.hp;
    entity.hp -= 5;
    expect(state.game.ents[0]!.hp).toBe(hp);
  });

  it("rejects malformed snapshots", () => {
    expect(() => deserializeOnlineState(null)).toThrow();
    expect(() => deserializeOnlineState(42)).toThrow();
    expect(() => deserializeOnlineState("not json")).toThrow();
    expect(() => deserializeOnlineState("{}")).toThrow();
    expect(() => deserializeOnlineState(JSON.stringify({ accMs: -1, game: {} }))).toThrow();
    expect(() =>
      deserializeOnlineState(
        JSON.stringify({ accMs: 0, game: { cfg: { seed: 1, slots: [0, 1] }, shared: true } }),
      ),
    ).toThrow();
  });

  it("routes local actions through the room controller", () => {
    let time = 0;
    const mesh = createTestMesh(1);
    const session = new AlienSiegeSession();
    const online = new AlienSiegeOnline(session, mesh.host, 0, true, "TEST01", { now: () => time });
    session.setOnline(online);
    online.start();

    session.apply({ t: "chat", m: 0 });
    expect(session.state?.msg.text ?? "").not.toContain("P1:");
    time = 16;
    online.update();
    expect(session.state?.msg.text ?? "").toContain("P1:");

    online.destroy();
  });
});

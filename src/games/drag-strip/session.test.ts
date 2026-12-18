// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { createRun } from "./logic";
import { DragStripSession } from "./session";

const KEY = "gamespace.v2.drag-strip";

describe("drag-strip session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("starts on the pick phase and requires a vehicle", () => {
    const session = new DragStripSession();
    expect(session.phase).toBe("pick");
    expect(session.act()).toBe("pick");
    expect(session.pickVehicle("dragster")).toBe(true);
    expect(session.playerVehicle?.id).toBe("dragster");
    expect(session.phase).toBe("stage");
  });

  it("stages, then false-starts when launching before the green", () => {
    const session = new DragStripSession();
    session.pickVehicle("dragster");
    session.stage();
    expect(session.phase).toBe("tree");
    expect(session.greenAt[0]).toBeGreaterThan(0);

    session.act(); // launch while the tree is still amber
    expect(session.run[0].fs).toBe(true);
    expect(session.phase).toBe("result");
    expect(session.result?.winner).toBe(1);
  });

  it("runs and finishes a clean round", () => {
    const session = new DragStripSession();
    session.pickVehicle("dragster");
    session.stage();

    for (let tick = 0; tick < 80; tick += 1) session.advance(50);
    expect(session.clockMs).toBeGreaterThan(session.greenAt[0]);

    session.act(); // launch
    expect(session.run[0].launched).toBe(true);

    let guard = 0;
    while (!session.run[0].done && guard < 2000) {
      guard += 1;
      const vehicle = session.playerVehicle;
      const run = session.run[0];
      if (vehicle && run.shifts.length < vehicle.gears - 1 && run.rpm >= vehicle.band[0]) {
        session.act();
      }
      session.advance(16);
    }
    expect(session.run[0].done).toBe(true);
    expect(session.run[0].et).not.toBeNull();

    for (let tick = 0; tick < 600 && session.phase !== "over"; tick += 1) session.advance(16);
    expect(session.phase).toBe("over");
    expect(session.result).not.toBeNull();
  });

  it("is deterministic for the same level", () => {
    const first = new DragStripSession();
    const second = new DragStripSession();
    first.pickVehicle("hatch");
    second.pickVehicle("hatch");
    first.stage();
    second.stage();
    expect(first.first).toBe(second.first);
    expect(first.stagger).toBe(second.stagger);
    expect(first.hold).toBe(second.hold);
    expect(first.botPlan).toEqual(second.botPlan);
  });

  it("marks cheat runs as assisted and keeps hints free", () => {
    const session = new DragStripSession();
    session.pickVehicle("ev");
    expect(session.assisted).toBe(false);
    session.toggleHint();
    expect(session.hintOn).toBe(true);
    expect(session.assisted).toBe(false);
    session.toggleCheat("nitro");
    expect(session.cheats.nitro).toBe(true);
    expect(session.assisted).toBe(true);
  });

  it("resets a run through the round fields", () => {
    const session = new DragStripSession();
    session.pickVehicle("sedan");
    session.stage();
    session.run[0] = createRun();
    session.restart();
    expect(session.phase).toBe("stage");
    expect(session.run[0].launched).toBe(false);
    expect(session.result).toBeNull();
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        unlocked: 9,
        bestLevel: 8,
        bestEt: 12.3,
        bestByLevel: { "8": 12.3 },
      }),
    );
    const session = new DragStripSession();
    expect(session.levelIndex).toBe(9);
    expect(session.unlocked).toBe(9);
    expect(session.bestEt).toBe(12.3);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestEt).toBeNull();
    expect(session.bestForLevel(8)).toBeNull();

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as { unlocked?: number };
    expect(stored.unlocked).toBe(1);
  });
});

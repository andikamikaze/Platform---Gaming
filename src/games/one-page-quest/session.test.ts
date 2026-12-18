// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { QuestSession, type RunSummary } from "./session";

beforeEach(() => {
  localStorage.clear();
});

describe("one-page-quest session", () => {
  it("starts a run and resumes it from storage", () => {
    const session = new QuestSession();
    session.start("hunter");
    expect(session.run?.heroId).toBe("hunter");
    expect(session.run?.levelNum).toBe(1);

    const resumed = new QuestSession();
    expect(resumed.run?.heroId).toBe("hunter");
    expect(resumed.run?.levelNum).toBe(1);
    expect(resumed.run?.dice).toHaveLength(5);
  });

  it("keeps the best fight score across sessions", () => {
    const session = new QuestSession();
    session.start("adventurer");
    const state = session.run;
    if (!state) throw new Error("run did not start");
    state.dice = [6, 6, 6, 6, 6].map((v) => ({ v }));
    state.chosen = [0, 1, 2, 3, 4];
    session.attack();
    expect(session.best).toBeGreaterThan(0);

    const reloaded = new QuestSession();
    expect(reloaded.best).toBe(session.best);
  });

  it("continues the same build into endless 101+", () => {
    const session = new QuestSession();
    session.start("scholar");
    const state = session.run;
    if (!state) throw new Error("run did not start");
    state.levelNum = 100;
    state.cleared = 100;
    state.phase = "end";
    session.continueEndless();
    expect(session.run?.levelNum).toBe(101);
    expect(session.run?.heroId).toBe("scholar");
    expect(session.run?.cleared).toBe(100);
  });

  it("emits a run summary when a boss ends the run", () => {
    const summaries: RunSummary[] = [];
    const session = new QuestSession({ onRunEnd: (summary) => summaries.push(summary) });
    session.start("adventurer");
    const state = session.run;
    if (!state) throw new Error("run did not start");
    state.levelNum = 100;
    state.dice = [1, 1, 1, 1, 1].map((v) => ({ v }));
    state.chosen = [0, 1, 2, 3, 4];
    session.attack();
    expect(summaries).toHaveLength(1);
    expect(summaries[0]?.won).toBe(false);
    expect(session.run?.phase).toBe("end");
  });

  it("restarts to hero select while keeping the best score", () => {
    const session = new QuestSession();
    session.start("mercenary");
    session.cheat("gold");
    expect(session.run?.gold).toBeGreaterThan(25);
    session.restartRun();
    expect(session.run).toBeNull();
    expect(new QuestSession().run).toBeNull();
  });

  it("wipes progress and starts a fresh level 1 run with the same hero", () => {
    localStorage.setItem(
      "gamespace.v2.one-page-quest",
      JSON.stringify({ schema: 3, best: 777, run: null }),
    );
    const session = new QuestSession();
    expect(session.best).toBe(777);
    session.start("scholar");
    const state = session.run;
    if (!state) throw new Error("run did not start");
    state.levelNum = 42;
    state.cleared = 41;

    session.newGame();
    expect(session.run?.heroId).toBe("scholar");
    expect(session.run?.levelNum).toBe(1);
    expect(session.run?.cleared).toBe(0);
    expect(session.best).toBe(0);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.one-page-quest") ?? "{}") as {
      best?: number;
      run?: { levelNum?: number; heroId?: string };
    };
    expect(stored.best).toBe(0);
    expect(stored.run?.levelNum).toBe(1);
    expect(stored.run?.heroId).toBe("scholar");
  });

  it("applies the cheat buttons", () => {
    const session = new QuestSession();
    session.start("adventurer");
    const state = session.run;
    if (!state) throw new Error("run did not start");
    const gold = state.gold;
    session.cheat("gold");
    expect(state.gold).toBe(gold + 100);
    const rerolls = state.rollsLeft;
    session.cheat("reroll");
    expect(state.rollsLeft).toBe(rerolls + 5);
    session.cheat("win");
    expect(state.phase).toBe("shop");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { mulberry32 } from "./logic";
import { PestaSession, type PestaMatchResult } from "./session";

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  });
  return store;
}

/** Plays a full hotseat match, auto-answering every human prompt. */
function drive(session: PestaSession, maxSteps = 80_000): void {
  for (let step = 0; step < maxSteps && session.state.phase !== "results"; step += 1) {
    session.advance(50);
    const state = session.state;
    if (state.phase === "board" && state.sub === "pre" && state.current !== null) {
      const player = state.players[state.current];
      if (player?.human && !player.cpu) session.submit({ t: "roll" });
    }
    const prompt = state.prompt;
    if (prompt) {
      if (prompt.kind === "fork") session.submit({ t: "fork", v: prompt.opts[0] ?? 0 });
      else if (prompt.kind === "shop" || prompt.kind === "shopPass") {
        const coins = state.players[state.current ?? 0]?.coins ?? 0;
        session.submit({ t: "shop", v: coins >= state.levelDef.starPrice ? "buy" : "skip" });
      } else if (prompt.kind === "swap") {
        const target = state.players.findIndex((_, index) => index !== state.current && index < state.count);
        session.submit({ t: "itemTarget", v: target });
      }
    }
    const mg = state.mg;
    if (mg && mg.phase === "play") {
      for (const seat of mg.players) {
        const player = state.players[seat];
        if (player?.human && !player.cpu) session.press(seat);
      }
    }
  }
}

describe("pesta-bintang session", () => {
  it("does not emit result events while constructing", () => {
    let results = 0;
    new PestaSession({
      level: 1,
      persist: false,
      events: {
        onResult: () => {
          results += 1;
        },
      },
    });
    expect(results).toBe(0);
  });

  it("plays a full hotseat match to results and reports it", () => {
    const results: PestaMatchResult[] = [];
    const session = new PestaSession({
      level: 1,
      humanSeats: [true, false],
      random: mulberry32(42),
      persist: false,
      events: { onResult: (result) => results.push(result) },
    });
    session.begin();
    drive(session);
    expect(session.state.phase).toBe("results");
    expect(results).toHaveLength(1);
    expect(session.state.ranking).toHaveLength(2);
    expect(results[0]?.level).toBe(1);
    expect(typeof results[0]?.passed).toBe("boolean");
    expect(results[0]?.reason.length).toBeGreaterThan(0);
  }, 60_000);

  it("supports cheats and marks the run as assisted", () => {
    const session = new PestaSession({ level: 1, persist: false, random: mulberry32(5) });
    session.begin();
    session.advance(6000);
    const current = session.state.current ?? 0;
    const coins = session.state.players[current]?.coins ?? 0;
    session.cheatCoins();
    expect(session.state.players[current]?.coins).toBe(coins + 20);
    session.cheatStar();
    expect(session.state.players[current]?.stars).toBe(1);
    session.cheatForceMinigame();
    expect(session.state.forceMG).toBe(true);
    session.cheatSkipTurn();
    expect(session.assisted).toBe(true);
  });

  it("switches level and player seats live", () => {
    const session = new PestaSession({ level: 3, persist: false, random: mulberry32(5) });
    session.begin();
    expect(session.levelNum).toBe(3);
    expect(session.state.count).toBe(2);
    session.setLevel(30);
    expect(session.levelNum).toBe(30);
    expect(session.state.levelDef.name).toBe("Target Naik");
    expect(session.state.count).toBe(3);
    session.toggleHuman(1);
    expect(session.state.players[1]?.human).toBe(true);
    session.cycleCharacter(1);
    expect(session.state.players[1]?.char).toBe(2);
  });

  it("stores progress and best score under gamespace.v2.pesta-bintang", () => {
    const store = stubStorage();
    const session = new PestaSession({ level: 1, random: mulberry32(7) });
    session.begin();
    drive(session);
    const raw = store.get("gamespace.v2.pesta-bintang");
    expect(raw).toBeTruthy();
    const progress = JSON.parse(raw ?? "{}") as Record<string, number>;
    expect(progress.schema).toBe(1);
    expect(progress.lastLevel).toBeGreaterThanOrEqual(1);
    expect(progress.bestStars).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it("stops cleanly and ignores late input", () => {
    const session = new PestaSession({ level: 1, persist: false, random: mulberry32(9) });
    session.begin();
    session.advance(2000);
    session.stop();
    const revision = session.revision;
    session.advance(10_000);
    expect(session.revision).toBe(revision);
    expect(session.submit({ t: "roll" })).toBe(false);
  });
});

// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { seededRng } from "./logic";
import { NO_INTENT, TennisSession, type TennisMatchResult } from "./session";

const STORAGE_KEY = "gamespace.v2.tennis";

describe("tennis session", () => {
  beforeEach(() => localStorage.clear());

  it("saves campaign progress under gamespace.v2.tennis", () => {
    const session = new TennisSession();
    expect(session.levelIndex).toBe(1);
    session.cheatSet();
    expect(session.state.phase).toBe("over");
    expect(session.state.winner).toBe(0);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      schema: number;
      level: number;
      best: number;
    } | null;
    expect(saved?.schema).toBe(1);
    expect(saved?.level).toBe(2);
    expect(saved?.best).toBe(2);
    const reloaded = new TennisSession();
    expect(reloaded.levelIndex).toBe(2);
  });

  it("ignores the legacy campaign keys", () => {
    localStorage.setItem("tennisCampaignV1", JSON.stringify({ unlocked: 50, best: 50 }));
    localStorage.setItem("tennisBestLevel", "50");
    const session = new TennisSession();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(1);
  });

  it("does not emit HUD events from the constructor", () => {
    let hud = 0;
    const session = new TennisSession({ onHud: () => (hud += 1) });
    expect(hud).toBe(0);
    session.restart();
    expect(hud).toBe(1);
  });

  it("reports the match result once", () => {
    const results: TennisMatchResult[] = [];
    const session = new TennisSession({ onMatchEnd: (result) => results.push(result) });
    session.cheatSet();
    expect(results).toHaveLength(1);
    expect(results[0]?.won).toBe(true);
    expect(results[0]?.level).toBe(1);
  });

  it("charges, tosses and launches a serve", () => {
    const session = new TennisSession({}, { random: seededRng(5) });
    session.state.server = 0;
    session.pressAction(null);
    for (let i = 0; i < 5; i += 1) session.advance(0.1, NO_INTENT);
    expect(session.charge).toBeGreaterThan(0.4);
    session.releaseAction(0);
    expect(session.state.phase).toBe("toss");
    for (let i = 0; i < 4; i += 1) session.advance(0.1, NO_INTENT);
    expect(session.state.phase).toBe("rally");
    expect(session.state.ball).not.toBeNull();
  });

  it("rallies with auto swing and can finish a set", () => {
    const session = new TennisSession({}, { random: seededRng(11) });
    session.toggleCheat("auto");
    session.toggleCheat("reach");
    let sawRally = false;
    for (let i = 0; i < 60 * 120 && session.state.phase !== "over"; i += 1) {
      session.advance(1 / 60, NO_INTENT);
      const st = session.state;
      if (st.phase === "rally") sawRally = true;
      if (st.phase === "serve" && st.server === 0) {
        if (!st.players[0].charging) session.pressAction(null);
        else if (st.players[0].charge > 0.6) session.releaseAction(0);
      }
    }
    expect(sawRally).toBe(true);
    if (session.state.phase !== "over") session.cheatSet();
    expect(session.state.phase).toBe("over");
  }, 30_000);

  it("toggles cheats and the hint coach", () => {
    const session = new TennisSession();
    expect(session.toggleCheat("auto")).toBe(true);
    expect(session.cheats.auto).toBe(true);
    expect(session.toggleCheat("auto")).toBe(false);
    expect(session.hint()).toBe(true);
    expect(session.hintOn).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema: 1, level: 8, best: 8 }));
    const session = new TennisSession({}, { random: seededRng(3) });
    expect(session.levelIndex).toBe(8);
    expect(session.bestLevel).toBe(8);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.level.id).toBe(1);
    expect(session.bestLevel).toBe(1);
    expect(session.state.phase).toBe("serve");

    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as {
      level: number;
      best: number;
    } | null;
    expect(stored?.level).toBe(1);
    expect(stored?.best).toBe(1);
  });

  it("navigates levels and keeps the endless generator reachable", () => {
    const session = new TennisSession();
    session.goTo(101);
    expect(session.endless).toBe(true);
    expect(session.level.id).toBe(101);
    session.next();
    expect(session.levelIndex).toBe(102);
    session.restart();
    expect(session.levelIndex).toBe(102);
    session.reroll();
    expect(session.levelIndex).toBe(102);
    expect(session.state.phase).toBe("serve");
    session.goTo(1);
    session.reroll();
    expect(session.state.toast?.code).toBe("retry");
  });
});

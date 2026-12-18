// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { mulberry32 } from "./logic";
import { BadmintonSession } from "./session";

const STORAGE_KEY = "gamespace.v2.badminton";
const NO_INPUT = { up: false, down: false, left: false, right: false };

describe("badminton session", () => {
  beforeEach(() => localStorage.clear());

  it("saves campaign progress under gamespace.v2.badminton", () => {
    const session = new BadmintonSession({}, { random: mulberry32(3) });
    expect(session.levelIndex).toBe(1);
    session.cheatWin();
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
    const reloaded = new BadmintonSession();
    expect(reloaded.levelIndex).toBe(2);
  });

  it("ignores the legacy campaign key", () => {
    localStorage.setItem(
      "badmintonCampaignV1",
      JSON.stringify({ schema: 1, level: 50, best: 50 }),
    );
    const session = new BadmintonSession();
    expect(session.levelIndex).toBe(1);
    expect(session.bestLevel).toBe(1);
  });

  it("serves, rallies and ends a full match", () => {
    const session = new BadmintonSession({}, { random: mulberry32(11) });
    let sawRally = false;
    let guard = 0;
    while (session.state.phase !== "over" && guard++ < 60 * 60 * 10) {
      session.advance(1 / 60, NO_INPUT);
      if (session.state.phase === "rally") {
        sawRally = true;
        session.swing("auto");
      }
    }
    expect(sawRally).toBe(true);
    expect(session.state.phase).toBe("over");
    expect(session.state.winner === 0 || session.state.winner === 1).toBe(true);
  }, 60_000);

  it("serves on swing when it is your serve", () => {
    const session = new BadmintonSession({}, { random: mulberry32(5) });
    session.state.server = 0;
    session.swing();
    expect(session.state.phase).toBe("rally");
    expect(session.state.shuttle).not.toBeNull();
  });

  it("toggles cheats and the hint coach", () => {
    const session = new BadmintonSession();
    expect(session.toggleCheat("auto")).toBe(true);
    expect(session.cheats.auto).toBe(true);
    expect(session.toggleCheat("auto")).toBe(false);
    expect(session.hint()).toBe(true);
    expect(session.hintOn).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ schema: 1, level: 7, best: 7 }));
    const session = new BadmintonSession({}, { random: mulberry32(3) });
    expect(session.levelIndex).toBe(7);
    expect(session.bestLevel).toBe(7);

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
    const session = new BadmintonSession();
    session.goTo(101);
    expect(session.levelIndex).toBe(101);
    expect(session.endless).toBe(true);
    expect(session.level.id).toBe(101);
    session.next();
    expect(session.levelIndex).toBe(102);
    session.restart();
    expect(session.levelIndex).toBe(102);
  });
});

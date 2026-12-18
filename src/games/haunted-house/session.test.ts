// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mulberry32 } from "./logic";
import { HauntedSession, type WinResult } from "./session";

describe("haunted-house session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("emits nothing from the constructor", () => {
    const onHud = vi.fn();
    const onWin = vi.fn();
    const onToast = vi.fn();
    new HauntedSession({ onHud, onWin, onToast });
    expect(onHud).not.toHaveBeenCalled();
    expect(onWin).not.toHaveBeenCalled();
    expect(onToast).not.toHaveBeenCalled();
  });

  it("stops the player at a closed door and lets them through an open one", () => {
    const session = new HauntedSession({}, mulberry32(42));
    const door = session.level.doors.find((entry) => entry.f === session.player.f);
    expect(door).toBeTruthy();
    if (!door) return;
    door.open = false;
    session.cheats.freeze = true;
    session.player.stair = null;
    session.player.x = door.x - 40;
    session.setInput({ l: 0, r: 1, u: 0, d: 0 });
    for (let i = 0; i < 120; i += 1) session.tick(0.05);
    expect(session.player.x).toBeCloseTo(door.x - 10, 5);
    door.open = true;
    session.tick(0.05);
    expect(session.player.x).toBeGreaterThan(door.x - 10);
  });

  it("picks up items and applies their effect", () => {
    const session = new HauntedSession({}, mulberry32(7));
    const item = session.level.items.find((entry) => entry.kind === "battery");
    expect(item).toBeTruthy();
    if (!item) return;
    session.player.f = item.f;
    session.player.x = item.x;
    session.player.stair = null;
    session.player.battery = 10;
    session.interact(item.id);
    expect(item.taken).toBe(true);
    expect(session.player.battery).toBe(70);
  });

  it("requires the right code at the front door", () => {
    const wins: WinResult[] = [];
    const session = new HauntedSession({ onWin: (result) => wins.push(result) }, mulberry32(3));
    session.player.f = session.level.exit.f;
    session.player.x = session.level.exit.x;
    session.player.stair = null;
    const wrong = session.code === "0000" ? "1111" : "0000";
    expect(session.enterCode(wrong)).toBe("wrong");
    expect(session.phase).toBe("playing");
    expect(session.enterCode(session.code)).toBe("win");
    expect(session.phase).toBe("won");
    expect(wins).toHaveLength(1);
    expect(wins[0]?.cheated).toBe(false);
  });

  it("rejects code entry away from the foyer door", () => {
    const session = new HauntedSession({}, mulberry32(11));
    session.player.f = 0;
    session.player.x = 60;
    session.player.stair = null;
    expect(session.enterCode(session.code)).toBe("far");
    expect(session.phase).toBe("playing");
  });

  it("marks a cheated win as recordless", () => {
    const wins: WinResult[] = [];
    const session = new HauntedSession({ onWin: (result) => wins.push(result) }, mulberry32(5));
    session.toggleCheat("god");
    session.player.f = session.level.exit.f;
    session.player.x = session.level.exit.x;
    session.player.stair = null;
    expect(session.enterCode(session.code)).toBe("win");
    expect(wins[0]?.cheated).toBe(true);
    expect(wins[0]?.bestTime).toBeNull();
  });

  it("loses a nerve when the ghost touches the player", () => {
    const session = new HauntedSession({}, mulberry32(9));
    session.ghost.dormT = 0;
    session.ghost.fleeT = 0;
    session.ghost.wps = [];
    session.ghost.repathT = 999;
    session.ghost.f = session.player.f;
    session.ghost.x = session.player.x;
    const before = session.nerves;
    session.tick(0.016);
    expect(session.nerves).toBe(before - 1);
    expect(session.player.inv).toBeGreaterThan(0);
  });

  it("shows the onboarding guide only once", () => {
    const session = new HauntedSession({}, mulberry32(17));
    expect(session.helpSeen).toBe(false);
    session.markHelpSeen();
    expect(session.helpSeen).toBe(true);
  });

  it("restarts a level with a fresh house and full resources", () => {
    const session = new HauntedSession({}, mulberry32(13));
    const item = session.level.items.find((entry) => entry.kind === "key");
    if (item) item.taken = true;
    session.player.battery = 12;
    session.timeLeft = 5;
    session.start(session.levelNum, false);
    expect(session.player.battery).toBe(100);
    expect(session.timeLeft).toBeGreaterThan(30);
    expect(session.level.items.every((entry) => !entry.taken)).toBe(true);
  });

  it("wipes saved progress and returns to level 1 on new game", () => {
    localStorage.setItem(
      "gamespace.v2.haunted-house",
      JSON.stringify({ schema: 1, maxUnlocked: 5, bestTimes: { "5": 40 }, helpSeen: true }),
    );
    const session = new HauntedSession({}, mulberry32(21));
    expect(session.unlocked).toBe(5);
    expect(session.levelNum).toBe(5);
    expect(session.bestTime).toBe(40);
    expect(session.helpSeen).toBe(true);

    session.newGame();
    expect(session.levelNum).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.bestTime).toBeNull();
    expect(session.helpSeen).toBe(false);
    expect(session.phase).toBe("playing");
    expect(session.foundCount()).toBe(0);

    const stored = JSON.parse(localStorage.getItem("gamespace.v2.haunted-house") ?? "{}") as {
      maxUnlocked?: number;
      bestTimes?: object;
    };
    expect(stored.maxUnlocked).toBe(1);
    expect(stored.bestTimes).toEqual({});
  });
});

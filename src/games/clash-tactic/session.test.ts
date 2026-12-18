// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeUnit, seededRand } from "./logic";
import { ClashTacticSession } from "./session";

const KEY = "gamespace.v2.clash-tactic";

beforeEach(() => {
  localStorage.clear();
});

function newSession(events: ConstructorParameters<typeof ClashTacticSession>[0] = {}): ClashTacticSession {
  return new ClashTacticSession(events, { random: seededRand(7) });
}

describe("clash-tactic session", () => {
  it("does not emit HUD or result events from the constructor", () => {
    const hud = vi.fn();
    const result = vi.fn();
    newSession({ onHud: hud, onResult: result });
    expect(hud).not.toHaveBeenCalled();
    expect(result).not.toHaveBeenCalled();
  });

  it("starts a stage with the legacy enemy board and a shop", () => {
    const session = newSession();
    session.startLevel(1);
    expect(session.phase).toBe("deploy");
    expect(session.round).toBe(1);
    expect(session.timer).toBe(25);
    expect(session.level.name).toBe("Goblin Scout");
    expect(session.enemy.board).toHaveLength(1);
    expect(session.player.shop).toHaveLength(3);
    expect(session.player.hp).toBe(30);
    expect(session.enemy.hp).toBe(10);
  });

  it("buys units and merges three identical picks", () => {
    const session = newSession();
    session.startLevel(1);
    session.player.shop = ["slinger", "slinger", "slinger"];
    session.player.elixir = 10;
    session.buyCard(0);
    session.buyCard(1);
    session.buyCard(2);
    const owned = [...session.player.board, ...session.player.bench];
    expect(owned).toHaveLength(1);
    expect(owned[0]?.unit.level).toBe(2);
    expect(session.player.elixir).toBe(7);
  });

  it("places a selected unit on the player rows", () => {
    const session = newSession();
    session.startLevel(1);
    session.player.shop = ["wolf", null, null];
    session.player.elixir = 5;
    session.buyCard(0);
    const unit = session.player.board[0]?.unit;
    expect(unit).toBeDefined();
    if (!unit) return;
    session.selected = { type: "board", uid: unit.uid };
    const outcome = session.tapCell(4, 5);
    expect(outcome.kind).toBe("move");
    expect(session.player.board[0]).toMatchObject({ x: 4, y: 5 });
    // Enemy rows are off limits for the player.
    expect(session.tapCell(0, 0).kind).not.toBe("move");
  });

  it("resolves a battle and advances the round clock", () => {
    const session = newSession();
    session.startLevel(1);
    session.player.board.push({ x: 0, y: 5, unit: makeUnit("behemoth", 3, "witness") });
    session.endDeploy();
    expect(session.phase).toBe("battle");
    expect(session.enemy.hp).toBeLessThan(10);
    session.tick(3);
    expect(["deploy", "won", "lost"]).toContain(session.phase);
    if (session.phase === "deploy") expect(session.round).toBe(2);
  });

  it("applies cheats, unlocks progress and finishes a stage", () => {
    const session = newSession();
    session.startLevel(1);
    session.applyCheat("elixir");
    expect(session.elixir).toBe(session.level.startElixir + 5);
    session.applyCheat("unlock");
    expect(session.unlocked).toBeGreaterThanOrEqual(2);
    session.applyCheat("enemy");
    expect(session.phase).toBe("won");
    expect(session.lastResult?.win).toBe(true);
  });

  it("serves endless stages after the campaign", () => {
    const session = newSession();
    session.startLevel(101);
    expect(session.isEndless).toBe(true);
    expect(session.level.endless).toBe(true);
    expect(session.label).toBe("Endless 1");
    expect(session.unlocked).toBeGreaterThanOrEqual(1);
  });

  it("restarts the current stage and navigates levels", () => {
    const session = newSession();
    session.startLevel(3);
    session.restart();
    expect(session.levelIndex).toBe(3);
    session.nextLevel();
    expect(session.levelIndex).toBe(4);
    session.prevLevel();
    expect(session.levelIndex).toBe(3);
  });
});

describe("clash-tactic new game", () => {
  it("wipes saved progress and starts over at level 1", () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        schema: 1,
        maxUnlocked: 12,
        lastLevel: 12,
        cleared: 11,
        bestScore: 900,
        wins: 8,
        losses: 3,
      }),
    );
    const session = newSession();
    expect(session.levelIndex).toBe(12);
    expect(session.unlocked).toBe(12);

    session.newGame();
    expect(session.levelIndex).toBe(1);
    expect(session.unlocked).toBe(1);
    expect(session.cleared).toBe(0);
    expect(session.bestScore).toBe(0);
    expect(session.phase).toBe("deploy");
    expect(session.round).toBe(1);

    const stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") as {
      maxUnlocked?: number;
      lastLevel?: number;
      bestScore?: number;
    };
    expect(stored.maxUnlocked).toBe(1);
    expect(stored.lastLevel).toBe(1);
    expect(stored.bestScore).toBe(0);
  });
});

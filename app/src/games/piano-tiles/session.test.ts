import { describe, expect, it } from "vitest";
import { TILE_H, ZONE_CENTER } from "./logic";
import { PianoTilesSession } from "./session";

function placeAtLine(session: PianoTilesSession, index: number): void {
  const tile = session.tiles[index];
  if (!tile) throw new Error(`missing tile ${index}`);
  tile.y = ZONE_CENTER - TILE_H / 2;
}

describe("piano-tiles session", () => {
  it("scores perfect and good taps with combo bonuses", () => {
    const session = new PianoTilesSession();
    session.setMode("solo");
    session.load(1);

    placeAtLine(session, 0);
    const first = session.tiles[0];
    expect(first).toBeDefined();
    expect(session.tap(first?.lane ?? 0, 0)).toBe("perfect");
    expect(session.players[0].perfect).toBe(1);
    expect(session.players[0].combo).toBe(1);
    expect(session.players[0].score).toBe(104);

    placeAtLine(session, 1);
    const second = session.tiles[1];
    expect(second).toBeDefined();
    if (second) second.y -= 30; // inside GOOD, outside PERFECT
    expect(session.tap(second?.lane ?? 0, 0)).toBe("good");
    expect(session.players[0].good).toBe(1);
    expect(session.players[0].combo).toBe(2);
    expect(session.players[0].score).toBe(104 + 64);
  });

  it("ends the duel after three misses", () => {
    const session = new PianoTilesSession();
    session.load(1);
    expect(session.mode).toBe("bot");
    for (let i = 0; i < 3; i += 1) session.tap(0, 0);
    expect(session.players[0].strikes).toBe(3);
    expect(session.over).toBe(true);
    expect(session.result?.reason).toBe("strikes");
    expect(session.result?.winner).toBe(1);
  });

  it("shields misses when the cheat is on", () => {
    const session = new PianoTilesSession();
    session.toggleCheat("shield");
    for (let i = 0; i < 5; i += 1) session.tap(0, 0);
    expect(session.players[0].strikes).toBe(0);
    expect(session.over).toBe(false);
    expect(session.cheated).toBe(true);
  });

  it("clears a solo level by hitting every tile", () => {
    const session = new PianoTilesSession();
    session.setMode("solo");
    const song = session.chart.length;
    let expected = 0;
    for (let i = 1; i <= song; i += 1) {
      expected += 100 + Math.min(40, i * 4);
      placeAtLine(session, i - 1);
      const tile = session.tiles[i - 1];
      expect(session.tap(tile?.lane ?? 0, 0)).toBe("perfect");
    }
    expect(session.over).toBe(true);
    expect(session.result?.reason).toBe("complete");
    expect(session.result?.winner).toBe(0);
    expect(session.result?.cleared).toBe(true);
    expect(session.players[0].score).toBe(expected);
    expect(session.unlocked).toBe(2);
    expect(session.bestLevel).toBe(1);
  });

  it("alternates tile owners in VS Bot and switches to solo", () => {
    const session = new PianoTilesSession();
    session.load(1);
    const owners = session.tiles.slice(0, 4).map((tile) => tile.owner);
    expect(new Set(owners).size).toBe(2);
    session.setMode("solo");
    expect(session.tiles.every((tile) => tile.owner === 0)).toBe(true);
  });

  it("force-wins without saving progress", () => {
    const session = new PianoTilesSession();
    session.forceWin();
    expect(session.over).toBe(true);
    expect(session.result?.reason).toBe("cheat");
    expect(session.result?.cheated).toBe(true);
    expect(session.unlocked).toBe(1);
  });

  it("hints the first unresolved player tile", () => {
    const session = new PianoTilesSession();
    session.setMode("solo");
    expect(session.hintTile()?.i).toBe(0);
    placeAtLine(session, 0);
    const tile = session.tiles[0];
    session.tap(tile?.lane ?? 0, 0);
    expect(session.hintTile()?.i).toBe(1);
  });
});

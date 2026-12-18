// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { ScrabbleSession } from "./session";
import { generateMoves, mulberry32 } from "./logic";

function seeded(mode: "solo" | "vsBot"): ScrabbleSession {
  const session = new ScrabbleSession({}, mulberry32(13));
  session.setup(mode, 13);
  return session;
}

function playBestMove(session: ScrabbleSession): boolean {
  const seat = session.current;
  if (!seat) return false;
  const moves = generateMoves(session.board, seat.rack, session.isFirstMove, 1);
  const top = moves[0];
  if (!top) return session.pass();
  // Translate placements into draft tiles (matching rack letters/blanks).
  const used = new Set<number>();
  for (const placement of top.placements) {
    const tile =
      seat.rack.find((t) => !used.has(t.id) && t.letter === placement.letter) ??
      seat.rack.find((t) => !used.has(t.id) && t.letter === null);
    if (!tile) return false;
    used.add(tile.id);
    if (!session.draftPlace(tile.id, placement.row, placement.col, placement.letter)) return false;
  }
  const result = session.playDraft();
  return result?.ok === true;
}

describe("scrabble session", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("solo practice starts with 7 tiles and a 93-tile bag", () => {
    const session = seeded("solo");
    expect(session.seats).toHaveLength(1);
    expect(session.seats[0]?.rack).toHaveLength(7);
    expect(session.bag).toHaveLength(93);
    expect(session.turn).toBe(0);
  });

  it("human draft plays through validation and refills the rack", () => {
    const session = seeded("solo");
    // Force a known rack so the draft is deterministic.
    const seat = session.seats[0] as (typeof session.seats)[number];
    seat.rack = [
      { id: 901, letter: "c", value: 3 },
      { id: 902, letter: "a", value: 1 },
      { id: 903, letter: "t", value: 1 },
      { id: 904, letter: "q", value: 10 },
      { id: 905, letter: "z", value: 10 },
      { id: 906, letter: "x", value: 8 },
      { id: 907, letter: "j", value: 8 },
    ];
    expect(session.draftPlace(951, 7, 6, "c")).toBe(false); // not on rack
    expect(session.draftPlace(901, 7, 6, "c")).toBe(true);
    expect(session.draftPlace(902, 7, 7, "a")).toBe(true);
    expect(session.draftPlace(903, 7, 8, "t")).toBe(true);
    const preview = session.previewDraft();
    expect(preview.ok).toBe(true);
    const played = session.playDraft();
    expect(played?.ok).toBe(true);
    expect(seat.score).toBe(10);
    expect(seat.rack).toHaveLength(7); // refilled from the bag
    expect(session.draft).toHaveLength(0);
    expect(session.movesPlayed).toBe(1);
  });

  it("plays a full solo game to completion", () => {
    const session = seeded("solo");
    let guard = 0;
    while (!session.over && guard < 300) {
      guard += 1;
      if (!playBestMove(session)) {
        if (session.bag.length >= 7) {
          const seat = session.current;
          if (seat && !session.exchange(seat.rack.slice(0, 2).map((t) => t.id))) break;
        } else if (!session.pass()) {
          break;
        }
      }
    }
    expect(session.over).toBe(true);
    expect(session.result?.totals[0]).toBeGreaterThan(0);
  }, 60_000);

  it("plays a full VS Bot match to a scored result", () => {
    const session = seeded("vsBot");
    expect(session.seats).toHaveLength(2);
    expect(session.seats[1]?.kind).toBe("bot");
    let guard = 0;
    while (!session.over && guard < 600) {
      guard += 1;
      const current = session.current;
      if (!current) break;
      if (current.kind === "bot") {
        if (!session.botAct()) break;
      } else if (!playBestMove(session)) {
        if (session.bag.length >= 7) {
          const seat = session.current;
          if (seat && session.exchange(seat.rack.slice(0, 2).map((t) => t.id))) continue;
        }
        if (!session.pass()) break;
      }
    }
    expect(session.over).toBe(true);
    expect(session.result?.totals).toHaveLength(2);
    expect(session.result?.winner).toBeGreaterThanOrEqual(0);
  }, 60_000);

  it("wipes the saved best score and starts a fresh match on new game", () => {
    localStorage.setItem("gamespace.v2.scrabble", JSON.stringify({ schema: 1, best: 321 }));
    const session = new ScrabbleSession({}, mulberry32(13));
    expect(session.bestSoloScore).toBe(321);
    session.setup("solo", 13);
    session.addBlankTile();
    expect(session.cheated).toBe(true);
    expect(session.seats[0]?.rack).toHaveLength(8);

    session.newGame();
    expect(session.bestSoloScore).toBeNull();
    expect(session.cheated).toBe(false);
    expect(session.over).toBe(false);
    expect(session.result).toBeNull();
    expect(session.draft).toHaveLength(0);
    expect(session.movesPlayed).toBe(0);
    expect(session.mode).toBe("solo");
    expect(session.seats).toHaveLength(1);
    expect(session.seats[0]?.rack).toHaveLength(7);
    expect(session.bag).toHaveLength(93);
    expect(localStorage.getItem("gamespace.v2.scrabble")).toBeNull();
  });
});

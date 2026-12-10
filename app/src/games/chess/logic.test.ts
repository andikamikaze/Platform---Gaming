import { describe, expect, it } from "vitest";
import {
  type Board,
  type Castling,
  type ChessState,
  type Color,
  applyMove,
  catPick,
  evaluateBoard,
  findForcedMate,
  inCheck,
  initialState,
  insufficientMaterial,
  legalMoves,
  materialEval,
  notate,
  parseFen,
  recomputeGameOver,
  sanDisambiguation,
  squareName,
} from "./logic";

function perft(fen: string, depth: number): number {
  const parsed = parseFen(fen);
  const walk = (board: Board, cast: Castling, ep: number, color: Color, left: number): number => {
    const moves = legalMoves(board, cast, ep, color);
    if (left <= 1) return moves.length;
    let total = 0;
    for (const move of moves) {
      const next = { b: board.slice(), cast: { ...cast }, ep };
      applyMove(next, move);
      total += walk(next.b, next.cast, next.ep, color === "w" ? "b" : "w", left - 1);
    }
    return total;
  };
  return walk(parsed.b, parsed.cast, parsed.ep, parsed.turn, depth);
}

function stateOf(fen: string): ChessState {
  const parsed = parseFen(fen);
  return {
    b: parsed.b,
    turn: parsed.turn,
    cast: parsed.cast,
    ep: parsed.ep,
    capW: [],
    capB: [],
    last: null,
    moves: [],
    over: null,
    eval: 0,
    half: parsed.half,
    keys: [],
    seats: ["w", "b"],
  };
}

describe("chess position", () => {
  it("parses the standard opening", () => {
    const parsed = parseFen("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    expect(parsed.b).toHaveLength(64);
    expect(parsed.b[0]).toBe("br");
    expect(parsed.b[4]).toBe("bk");
    expect(parsed.b[60]).toBe("wk");
    expect(parsed.b[63]).toBe("wr");
    expect(parsed.turn).toBe("w");
    expect(parsed.cast).toEqual({ K: true, Q: true, k: true, q: true });
  });

  it("names squares row-major from a8", () => {
    expect(squareName(0)).toBe("a8");
    expect(squareName(7)).toBe("h8");
    expect(squareName(56)).toBe("a1");
    expect(squareName(63)).toBe("h1");
  });

  it("counts material from White's perspective", () => {
    const parsed = parseFen("4k3/8/8/8/8/8/8/4KQ2 w - - 0 1");
    expect(materialEval(parsed.b)).toBe(920);
  });
});

describe("chess move generation", () => {
  it("matches perft on the opening (20 / 400 / 8902)", () => {
    const start = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    expect(perft(start, 1)).toBe(20);
    expect(perft(start, 2)).toBe(400);
    expect(perft(start, 3)).toBe(8902);
  });

  it("matches perft on Kiwipete", () => {
    const kiwipete = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";
    expect(perft(kiwipete, 1)).toBe(48);
    expect(perft(kiwipete, 2)).toBe(2039);
  });

  it("generates both castles and drops the rights after moving", () => {
    const parsed = parseFen("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    const moves = legalMoves(parsed.b, parsed.cast, parsed.ep, parsed.turn);
    expect(moves.some((move) => move.f === 60 && move.t === 62 && move.flag === "ck")).toBe(true);
    expect(moves.some((move) => move.f === 60 && move.t === 58 && move.flag === "cq")).toBe(true);
    const castle = moves.find((move) => move.flag === "ck");
    expect(castle).toBeDefined();
    if (!castle) return;
    const next = { b: parsed.b.slice(), cast: { ...parsed.cast }, ep: parsed.ep };
    applyMove(next, castle);
    expect(next.cast.K).toBe(false);
    expect(next.cast.Q).toBe(false);
    expect(next.b[62]).toBe("wk");
    expect(next.b[61]).toBe("wr");
  });

  it("captures en passant", () => {
    const parsed = parseFen("8/8/8/3pP3/8/8/8/4K2k w - d6 0 1");
    const move = legalMoves(parsed.b, parsed.cast, parsed.ep, parsed.turn).find(
      (entry) => entry.f === 28 && entry.t === 19,
    );
    expect(move).toMatchObject({ f: 28, t: 19, flag: "ep" });
    if (!move) return;
    const next = { b: parsed.b.slice(), cast: { ...parsed.cast }, ep: parsed.ep };
    const captured = applyMove(next, move);
    expect(captured).toBe("bp");
    expect(next.b[27]).toBeNull();
    expect(next.b[19]).toBe("wp");
  });

  it("promotes a pawn to a queen", () => {
    const parsed = parseFen("8/P7/8/8/8/8/8/4K2k w - - 0 1");
    const move = legalMoves(parsed.b, parsed.cast, parsed.ep, parsed.turn).find(
      (entry) => entry.f === 8 && entry.t === 0,
    );
    expect(move?.flag).toBe("pp");
    if (!move) return;
    const next = { b: parsed.b.slice(), cast: { ...parsed.cast }, ep: parsed.ep };
    applyMove(next, move);
    expect(next.b[0]).toBe("wq");
  });

  it("detects checkmate and stalemate", () => {
    const mate = stateOf("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3");
    recomputeGameOver(mate);
    expect(mate.over).toEqual({ kind: "mate", win: "b" });

    const stale = stateOf("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(inCheck(stale.b, stale.turn)).toBe(false);
    recomputeGameOver(stale);
    expect(stale.over).toEqual({ kind: "stale", win: null });
  });

  it("detects insufficient material and the fifty-move rule", () => {
    expect(insufficientMaterial(parseFen("8/8/8/4k3/8/8/4K3/8 w - - 0 1").b)).toBe(true);
    expect(insufficientMaterial(parseFen("8/8/8/4k3/8/8/4K3/7R w - - 0 1").b)).toBe(false);

    const fifty = { ...initialState(), half: 100, keys: ["a", "b", "c"] };
    recomputeGameOver(fifty);
    expect(fifty.over).toEqual({ kind: "fifty", win: null });
  });

  it("detects threefold repetition through position keys", () => {
    const state = initialState();
    const key = "same";
    state.keys = [key, key, key];
    recomputeGameOver(state);
    expect(state.over).toEqual({ kind: "repeat", win: null });
  });
});

describe("chess notation", () => {
  it("writes simple and capturing moves", () => {
    const start = stateOf("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
    const legal = legalMoves(start.b, start.cast, start.ep, start.turn);
    const e4 = legal.find((move) => move.f === 52 && move.t === 36);
    expect(e4).toBeDefined();
    if (e4) {
      const piece = start.b[e4.f];
      expect(piece).toBe("wp");
      if (piece) expect(notate(e4, piece, false, false, false, sanDisambiguation(e4, piece, legal, start.b))).toBe("e4");
    }

    const capture = stateOf("4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1");
    const captureLegal = legalMoves(capture.b, capture.cast, capture.ep, capture.turn);
    const exd5 = captureLegal.find((move) => move.f === 36 && move.t === 27);
    expect(exd5).toBeDefined();
    if (exd5) {
      const piece = capture.b[exd5.f];
      if (piece) expect(notate(exd5, piece, true, false, false, "")).toBe("exd5");
    }
  });

  it("disambiguates two knights heading for the same square", () => {
    const state = stateOf("8/8/8/8/8/5N2/8/1N4K1 w - - 0 1");
    const legal = legalMoves(state.b, state.cast, state.ep, state.turn);
    const move = legal.find((entry) => entry.f === 45 && entry.t === 51);
    expect(move).toBeDefined();
    if (!move) return;
    const piece = state.b[move.f];
    expect(piece).toBe("wn");
    if (piece) expect(sanDisambiguation(move, piece, legal, state.b)).toBe("f");
  });
});

describe("chess evaluation and search", () => {
  it("prefers White when White is up a queen", () => {
    const up = parseFen("4k3/8/8/8/8/8/8/4KQ2 w - - 0 1").b;
    const down = parseFen("4k3/8/8/8/8/8/8/4K2q w - - 0 1").b;
    expect(evaluateBoard(up)).toBeGreaterThan(0);
    expect(evaluateBoard(down)).toBeLessThan(0);
  });

  it("finds a mate in one and rejects a quiet opening", () => {
    expect(findForcedMate(stateOf("6k1/5ppp/8/8/8/8/8/4R2K w - - 0 1"), 1)).toBe("mate");
    expect(findForcedMate(stateOf("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"), 1)).toBe("no-mate");
  });

  it("picks a legal, repeatable cat-bot move with a seeded RNG", () => {
    const state = initialState();
    const config = {
      elo: 800,
      name: "Test cat",
      depth: 1,
      q: false,
      maxLoss: 380,
      weakness: 0,
      noise: 0,
    };
    let seed = 7;
    const random = (): number => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    const first = catPick(state, config, random);
    seed = 7;
    const second = catPick(state, config, random);
    expect(first).toEqual(second);
    expect(first).not.toBeNull();
    if (first) {
      expect(legalMoves(state.b, state.cast, state.ep, state.turn)).toContainEqual(first);
    }
  });
});

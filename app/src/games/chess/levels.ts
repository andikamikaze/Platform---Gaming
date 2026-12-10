/*
 * Campaign data for chess. Levels 1-100 are the handcrafted table ported from
 * Gaming/chess.js; 101+ is its deterministic endless generator, seeded with
 * mulberry32 (never Math.random) and sanitised so every generated position is
 * playable.
 */
import { getLevel, staticLevels } from "../../engine/levels/campaign";
import type { LevelCampaign, LevelEnvelope } from "../../engine/levels/types";
import {
  type ChessState,
  type Color,
  type Move,
  type ParsedFen,
  WHITE,
  applyMove,
  fenProblems,
  inCheck,
  legalMoves,
  materialEval,
  mulberry32,
  opponent,
  parseFen,
} from "./logic";

export type ChessObjective =
  | { type: "mate"; in?: number }
  | { type: "advantage"; evalCp?: number }
  | { type: "win" };

export interface ChessLevel {
  name: string;
  /** FEN position (board, turn, castling, en passant, half-move clock). */
  fen: string;
  objective: ChessObjective;
  /** Cat-bot index into CAT_BOTS (0-4). */
  ai: number;
  /** The campaign player's colour. */
  player: Color;
  endless?: boolean;
}

interface LegacyLevel {
  id: number;
  name: string;
  fen: string;
  objective: ChessObjective;
  ai: number;
  player: string;
}

export const CAMPAIGN_LEVELS = 100;

/*
 * Extracted from the LEVELS table in Gaming/chess.js. Levels 2 and 17 had the
 * opponent king already in check (an illegal FEN), so their rooks moved to a
 * legal square without changing the puzzle idea. Objectives the legacy engine
 * could never satisfy (no mate in one/two, or an advantage already reached at
 * move 0) were relaxed to "win" or retargeted, so every level passes the
 * campaign validator.
 */
const LEGACY_LEVELS: readonly LegacyLevel[] = [
  // 1-10: Mate in 1 (tutorial)
  { id: 1, name: "Back Rank", fen: "6k1/5ppp/8/8/8/8/8/4R2K w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 2, name: "Rook Lift", fen: "6k1/5ppp/8/8/8/3R4/5PPP/6K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 3, name: "Queen Finish", fen: "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 4, name: "Smothered", fen: "6rk/6pp/7N/8/8/8/8/7K w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 5, name: "Scholar Threat", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 6, name: "Corner Net", fen: "1k6/ppp5/8/8/8/8/6PP/R6K w - - 0 1", objective: { type: "win" }, ai: 0, player: "w" },
  { id: 7, name: "Bishop Queen", fen: "6k1/5ppp/8/8/8/2B5/5PPP/3Q2K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 8, name: "Two Rooks", fen: "6k1/8/8/8/8/8/4R3/4R1K1 w - - 0 1", objective: { type: "win" }, ai: 0, player: "w" },
  { id: 9, name: "Ladder Setup", fen: "k7/8/1K6/8/8/8/8/6R1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 10, name: "Knight Fork Mate", fen: "r3k2r/ppp2ppp/8/3N4/8/8/PPP2PPP/R3K2R w KQkq - 0 1", objective: { type: "advantage", evalCp: 450 }, ai: 0, player: "w" },

  // 11-20: Mate in 1 / easy tactics
  { id: 11, name: "Back Rank Pin", fen: "6k1/5ppp/8/8/8/5N2/5PPP/4R1K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 12, name: "Queen Swoop", fen: "5rk1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", objective: { type: "win" }, ai: 0, player: "w" },
  { id: 13, name: "Rook File", fen: "6k1/5p1p/6p1/8/8/8/5PPP/R5K1 w - - 0 1", objective: { type: "win" }, ai: 0, player: "w" },
  { id: 14, name: "Dark Square", fen: "6k1/6pp/8/8/8/2B5/6PP/3R2K1 w - - 0 1", objective: { type: "win" }, ai: 0, player: "w" },
  { id: 15, name: "Pawn Shield", fen: "2k5/2p5/2K5/8/8/8/8/5R2 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 16, name: "Simple Mate", fen: "7k/5Qpp/8/8/8/8/6PP/6K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 17, name: "Edge Trap", fen: "k7/1p6/1K6/8/8/8/8/7R w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 18, name: "Quiet Rook", fen: "6k1/5ppp/8/8/8/8/4RPPP/6K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },
  { id: 19, name: "Queen Corner", fen: "7k/7p/6p1/8/8/8/6PP/3Q2K1 w - - 0 1", objective: { type: "win" }, ai: 0, player: "w" },
  { id: 20, name: "Double Threat", fen: "6k1/5ppp/8/8/8/6Q1/5PPP/6K1 w - - 0 1", objective: { type: "mate", in: 1 }, ai: 0, player: "w" },

  // 21-35: Win / mate in 2
  { id: 21, name: "Two Move Tactic", fen: "2r3k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 22, name: "Queen and Bishop", fen: "r1b2rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQ - 4 5", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 23, name: "Open File", fen: "6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1", objective: { type: "mate", in: 2 }, ai: 1, player: "w" },
  { id: 24, name: "Greek Gift Setup", fen: "r1bq1rk1/pppn1ppp/3bpn2/3p4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 25, name: "King Hunt", fen: "3r2k1/5ppp/8/8/8/8/5PPP/3QR1K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 26, name: "Mate Net", fen: "6k1/6pp/8/6N1/8/8/6PP/5R1K w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 27, name: "Rook Swing", fen: "6k1/pp3ppp/8/8/8/8/PP3PPP/4R1K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 28, name: "Fork Chance", fen: "r3k2r/ppp2ppp/2n5/3N4/3P4/8/PPP2PPP/R3K2R w KQkq - 0 1", objective: { type: "advantage", evalCp: 250 }, ai: 1, player: "w" },
  { id: 29, name: "Central Break", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 30, name: "Double Rook", fen: "r5k1/5ppp/8/8/8/8/5PPP/R3R1K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 31, name: "Queen Trap", fen: "r4rk1/ppp2ppp/2n5/3qp3/8/2P2N2/PP3PPP/R1BQR1K1 w - - 0 1", objective: { type: "advantage", evalCp: 400 }, ai: 1, player: "w" },
  { id: 32, name: "Minor Piece Push", fen: "r1bqkb1r/pppp1ppp/2n2n2/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 33, name: "Endgame Edge", fen: "8/6k1/8/8/8/6P1/5PK1/4R3 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 34, name: "Passed Pawn", fen: "6k1/5ppp/8/8/3P4/8/5PPP/4R1K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },
  { id: 35, name: "Clean Finish", fen: "2r3k1/5ppp/8/8/8/5Q2/5PPP/6K1 w - - 0 1", objective: { type: "win" }, ai: 1, player: "w" },

  // 36-50: Tactical wins (medium)
  { id: 36, name: "Open King", fen: "r1bq1rk1/ppp2ppp/2n2n2/3pp3/1bPP4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 0 6", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 37, name: "Pin and Win", fen: "r2qkb1r/ppp2ppp/2n2n2/3ppb2/3P4/2N1PN2/PPP2PPP/R1BQKB1R w KQkq - 0 5", objective: { type: "advantage", evalCp: 200 }, ai: 2, player: "w" },
  { id: 38, name: "Isolated Pawn", fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 4 5", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 39, name: "Rook Activity", fen: "2rq1rk1/pp2bppp/2npbn2/4p3/4P3/1NN1BP2/PPP1B1PP/R2Q1RK1 w - - 0 10", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 40, name: "Kingside Pressure", fen: "r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 41, name: "Space Advantage", fen: "rnbqkb1r/pp3ppp/3ppn2/2p5/3PP3/2N2N2/PPP2PPP/R1BQKB1R w KQkq - 0 5", objective: { type: "advantage", evalCp: 250 }, ai: 2, player: "w" },
  { id: 42, name: "Queenless Middlegame", fen: "r1b2rk1/ppp1bppp/2n2n2/3pp3/4P3/2NP1N2/PPP1BPPP/R1B2RK1 w - - 0 8", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 43, name: "Bad Bishop", fen: "r2q1rk1/ppp1bppp/2n1bn2/3pp3/4P3/1PNP1N2/PBP1BPPP/R2Q1RK1 w - - 0 9", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 44, name: "Knight Outpost", fen: "r1bq1rk1/pp2bppp/2n2n2/2ppp3/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 8", objective: { type: "advantage", evalCp: 250 }, ai: 2, player: "w" },
  { id: 45, name: "File Control", fen: "2r2rk1/pp2bppp/2nqbn2/3pp3/3P4/2N1PN2/PPQ1BPPP/2RR2K1 w - - 0 12", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 46, name: "Minority Attack", fen: "r1bq1rk1/pp3ppp/2n1pn2/2bp4/3P4/2NBPN2/PP3PPP/R1BQ1RK1 w - - 0 8", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 47, name: "Rook Endgame", fen: "8/5pk1/6p1/8/8/6P1/5PKP/3R4 w - - 0 1", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 48, name: "Opposite Bishops", fen: "2b2rk1/pp3ppp/2n1p3/3p4/3P4/2P1BN2/PP3PPP/4RBK1 w - - 0 14", objective: { type: "advantage", evalCp: 500 }, ai: 2, player: "w" },
  { id: 49, name: "Central Majority", fen: "r4rk1/pp2bppp/2n1pn2/2pp4/3P4/2P1PN2/PP1NBPPP/R2R2K1 w - - 0 11", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 50, name: "Milestone Push", fen: "r1bq1rk1/ppp2ppp/2n2n2/3pp3/2PP4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 0 6", objective: { type: "win" }, ai: 2, player: "w" },

  // 51-70: Harder campaign wins
  { id: 51, name: "Sicilian Start", fen: "rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 52, name: "French Defense", fen: "rnbqkbnr/pppp1ppp/4p3/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 53, name: "Caro-Kann", fen: "rnbqkbnr/pp1ppppp/2p5/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 54, name: "Italian Game", fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 55, name: "Scandinavian", fen: "rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 56, name: "Queen's Gambit", fen: "rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b KQkq - 0 2", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 57, name: "London Setup", fen: "rnbqkb1r/ppp1pppp/5n2/3p4/3P1B2/5N2/PPP1PPPP/RN1QKB1R b KQkq - 3 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 58, name: "King's Indian", fen: "rnbqkb1r/pppppp1p/5np1/8/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 59, name: "Slav Structure", fen: "rnbqkbnr/pp2pppp/2p5/3p4/2PP4/8/PP2PPPP/RNBQKBNR w KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 60, name: "English Opening", fen: "rnbqkbnr/pppp1ppp/8/4p3/2P5/8/PP1PPPPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 61, name: "Nimzo Tension", fen: "rnbqk2r/pppp1ppp/4pn2/8/1bPP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 2 4", objective: { type: "advantage", evalCp: 200 }, ai: 3, player: "w" },
  { id: 62, name: "Ruy Lopez", fen: "r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 63, name: "Pirc Defense", fen: "rnbqkb1r/ppp1pppp/3p1n2/8/3PP3/8/PPP2PPP/RNBQKBNR w KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 64, name: "Alekhine", fen: "rnbqkb1r/pppppppp/5n2/8/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 1 2", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 65, name: "Dutch Defense", fen: "rnbqkbnr/ppppp1pp/8/5p2/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 2", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 66, name: "Benoni", fen: "rnbqkb1r/pp1p1ppp/4pn2/2pP4/2P5/8/PP2PPPP/RNBQKBNR w KQkq - 0 4", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 67, name: "Grunfeld", fen: "rnbqkb1r/ppp1pp1p/5np1/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR w KQkq - 0 4", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 68, name: "Open Sicilian", fen: "rnbqkbnr/pp2pppp/3p4/2p5/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 69, name: "Vienna", fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/2N5/PPPP1PPP/R1BQKBNR b KQkq - 1 2", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 70, name: "Catalan", fen: "rnbqkb1r/pppp1ppp/4pn2/8/2PP4/6P1/PP2PP1P/RNBQKBNR b KQkq - 0 3", objective: { type: "win" }, ai: 3, player: "w" },

  // 71-90: Hard wins (strong AI)
  { id: 71, name: "Rook Lift Attack", fen: "r4rk1/ppp2ppp/2nq1n2/3pp3/4P3/2PP1N2/PP1N1PPP/R2QR1K1 w - - 0 10", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 72, name: "Queenside Castle", fen: "r3kb1r/pppqpppp/2n2n2/3p4/3P1Bb1/2N1PN2/PPPQ1PPP/R3KB1R w KQkq - 4 6", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 73, name: "Pawn Storm", fen: "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/R3KB1R w KQ - 0 9", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 74, name: "Maroczy Bind", fen: "r1bqkb1r/pp2pppp/2np1n2/8/2P1P3/2N2N2/PP3PPP/R1BQKB1R b KQkq - 0 6", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 75, name: "IQP Battle", fen: "r1bq1rk1/pp2bppp/2n2n2/3p4/3P4/2N1BN2/PP2BPPP/R2Q1RK1 w - - 0 10", objective: { type: "advantage", evalCp: 200 }, ai: 3, player: "w" },
  { id: 76, name: "Hedgehog", fen: "r1bq1rk1/1p2bppp/p1nppn2/8/3NP3/2N1B3/PPPQ1PPP/2KR1B1R w - - 0 10", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 77, name: "Tactical Center", fen: "r2q1rk1/pp2bppp/2n1bn2/2ppp3/4P3/2PP1NP1/PP1N1PBP/R1BQ1RK1 w - - 0 9", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 78, name: "Dragon Shell", fen: "r1bq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1B3/PPPQ1PPP/2KR1B1R w - - 0 9", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 79, name: "Najdorf", fen: "rnbqkb1r/1p2pppp/p2p1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 0 6", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 80, name: "Classical Mainline", fen: "r1bq1rk1/ppp1bppp/2n2n2/3pp3/3P4/2N1PN2/PP2BPPP/R1BQ1RK1 w - - 0 8", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 81, name: "Endgame Squeeze", fen: "8/pp3pk1/2p3p1/3p4/3P4/2P2PP1/PP4K1/8 w - - 0 1", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 82, name: "Rook and Pawns", fen: "8/5pkp/6p1/8/8/5PP1/5K1P/3R4 w - - 0 1", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 83, name: "Minor Piece Endgame", fen: "8/pp3pkp/2n3p1/8/8/2N2PP1/PP4KP/8 w - - 0 1", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 84, name: "Bishop vs Knight", fen: "8/pp3pkp/2b3p1/8/8/5NP1/PP3PKP/8 w - - 0 1", objective: { type: "advantage", evalCp: 200 }, ai: 3, player: "w" },
  { id: 85, name: "Queen Endgame", fen: "6k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1", objective: { type: "win" }, ai: 3, player: "w" },
  { id: 86, name: "Defensive Hold", fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 4 4", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 87, name: "Counterplay", fen: "rnbq1rk1/ppp1bppp/4pn2/3p4/2PP4/2N1PN2/PP3PPP/R1BQKB1R w KQ - 0 6", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 88, name: "Open c-File", fen: "2rq1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR3R w - - 0 10", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 89, name: "Breakthrough", fen: "r2q1rk1/1pp1bppp/p1npbn2/4p3/4P3/1NN1BP2/PPPQB1PP/2KR3R w - - 0 10", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 90, name: "Final Prep", fen: "r1bq1rk1/pp2ppbp/2np1np1/8/2PNP3/2N1B3/PP2BPPP/R2Q1RK1 w - - 0 9", objective: { type: "win" }, ai: 4, player: "w" },

  // 91-100: Milestone hard levels
  { id: 91, name: "Master Tactic", fen: "r2q1rk1/ppp2ppp/2n1bn2/2bpp3/4P3/2PP1N2/PP1NBPPP/R1BQ1RK1 w - - 0 8", objective: { type: "advantage", evalCp: 250 }, ai: 4, player: "w" },
  { id: 92, name: "Deep Defense", fen: "r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2PP1N2/PP3PPP/RNBQ1RK1 w - - 0 7", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 93, name: "Sharp Sicilian", fen: "r1bqkb1r/pp2pppp/2np1n2/8/3NP3/2N5/PPP2PPP/R1BQKB1R w KQkq - 2 6", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 94, name: "Endgame Test", fen: "6k1/5ppp/8/8/8/5N2/5PPP/4R1K1 w - - 0 1", objective: { type: "win" }, ai: 2, player: "w" },
  { id: 95, name: "Material Race", fen: "r3k2r/ppp2ppp/2n5/3qp3/3P4/2P2N2/PP3PPP/R2QR1K1 w kq - 0 10", objective: { type: "advantage", evalCp: 300 }, ai: 4, player: "w" },
  { id: 96, name: "Pressure Cooker", fen: "2rq1rk1/pp2bppp/2n1pn2/3p4/3P4/2N1PN2/PPQ1BPPP/2RR2K1 w - - 0 12", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 97, name: "Grand Finale Setup", fen: "r1bq1rk1/pp2bppp/2nppn2/8/3NP3/2N1B3/PPPQ1PPP/2KR1B1R w - - 0 9", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 98, name: "Last Stand", fen: "r2q1rk1/pp2ppbp/2np1np1/8/2PNP3/2N1BP2/PP1Q2PP/R3KB1R w KQ - 0 10", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 99, name: "Mittens Gate", fen: "r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQkq - 4 5", objective: { type: "win" }, ai: 4, player: "w" },
  { id: 100, name: "Cat Champion", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1", objective: { type: "win" }, ai: 4, player: "w" },
];

/** Safe deterministic fallbacks when a generated position is unusable. */
const FALLBACK_FENS: readonly string[] = [
  "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  "8/8/8/4k3/8/8/4K3/7R w - - 0 1",
  "8/8/8/4k3/8/8/4K3/6Q1 w - - 0 1",
  "4k3/8/8/8/8/8/8/4K2R w K - 0 1",
];

function toLevel(entry: LegacyLevel): ChessLevel {
  return {
    name: entry.name,
    fen: entry.fen,
    objective: entry.objective,
    ai: Math.max(0, Math.min(4, Math.floor(entry.ai))),
    player: entry.player === "b" ? "b" : WHITE,
  };
}

function difficultyFor(index: number): number {
  return Math.min(10, 1 + Math.floor((index - 1) / 10));
}

function pick<T>(items: readonly T[], random: () => number): T {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) throw new Error("Cannot pick from an empty list.");
  return item;
}

/** Legacy generateLevel() template result. */
function legacyGenerated(index: number): ChessLevel {
  const random = mulberry32((index * 2654435761) >>> 0);
  const tier = Math.min(4, Math.floor((index - 101) / 25));
  const ai = Math.min(4, 2 + Math.floor((index - 101) / 30));
  const player: Color = random() < 0.85 ? WHITE : "b";

  const templates: readonly (() => { fen: string; objective: ChessObjective; ai: number })[] = [
    // Back-rank / mate pressure setups.
    () => {
      const fen = pick(
        [
          "6k1/5ppp/8/8/8/8/5PPP/4R1K1",
          "6k1/5ppp/8/8/2B5/8/5PPP/4R1K1",
          "5rk1/5ppp/8/8/8/2Q5/5PPP/6K1",
          "6k1/5p1p/6p1/8/8/8/5PPP/3R2K1",
        ],
        random,
      );
      return { fen: `${fen} w - - 0 1`, objective: { type: "mate", in: 1 }, ai: Math.max(0, ai - 2) };
    },
    // Mate in 2 style.
    () => {
      const fen = pick(
        [
          "r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4",
          "2r3k1/5ppp/8/8/8/8/5PPP/3Q2K1 w - - 0 1",
          "r1b2rk1/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQK2R w KQ - 4 5",
          "6k1/5ppp/8/8/8/5Q2/5PPP/6K1 w - - 0 1",
        ],
        random,
      );
      return { fen, objective: { type: "mate", in: 2 }, ai: Math.max(1, ai - 1) };
    },
    // Advantage / win.
    () => {
      const fen = pick(
        [
          "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3",
          "rnbqkb1r/pppppppp/5n2/8/3PP3/8/PPP2PPP/RNBQKBNR b KQkq - 0 2",
          "r2q1rk1/ppp2ppp/2np1n2/2b1p1B1/2B1P1b1/2NP1N2/PPP2PPP/R2Q1RK1 w - - 0 8",
          "4k3/ppp2ppp/8/8/8/8/PPP2PPP/4R1K1 w - - 0 1",
        ],
        random,
      );
      return { fen, objective: { type: "advantage", evalCp: 250 + tier * 50 }, ai: Math.max(1, ai) };
    },
    // Full-game win.
    () => {
      const fen = pick(
        [
          "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
          "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
          "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
          "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
        ],
        random,
      );
      return { fen, objective: { type: "win" }, ai: Math.min(4, ai + (tier > 2 ? 1 : 0)) };
    },
  ];

  const tierIndex = index % 5 === 0 ? 3 : index % 3 === 0 ? 2 : index % 2 === 0 ? 1 : 0;
  const template = templates[tierIndex]?.() ?? templates[0]?.();
  if (!template) throw new Error("Chess generator has no templates.");
  return {
    name: `Endless ${index}`,
    fen: template.fen,
    objective: template.objective,
    ai: Math.max(0, Math.min(4, template.ai)),
    player,
  };
}

/** True when the side to move has a one-move checkmate. */
function hasMateInOne(parsed: ParsedFen): boolean {
  const legal: Move[] = legalMoves(parsed.b, parsed.cast, parsed.ep, parsed.turn);
  for (const move of legal) {
    const next = {
      b: parsed.b.slice(),
      cast: { ...parsed.cast },
      ep: parsed.ep,
    };
    applyMove(next, move);
    const replies = legalMoves(next.b, next.cast, next.ep, opponent(parsed.turn));
    if (replies.length === 0 && inCheck(next.b, opponent(parsed.turn))) return true;
  }
  return false;
}

/**
 * Makes a legacy generated position safe to ship: valid FEN, both kings, a
 * legal move for the player and an objective that can actually be pursued.
 */
function sanitizeGenerated(index: number, level: ChessLevel): ChessLevel {
  const problems = fenProblems(level.fen);
  const parsed = parseFen(level.fen);
  const legal = legalMoves(parsed.b, parsed.cast, parsed.ep, parsed.turn);
  if (problems.length > 0 || legal.length === 0 || inCheck(parsed.b, opponent(parsed.turn))) {
    const fallback = FALLBACK_FENS[index % FALLBACK_FENS.length] ?? FALLBACK_FENS[0];
    if (!fallback) throw new Error("Chess fallback FEN missing.");
    const fallbackParsed = parseFen(fallback);
    return {
      name: level.name,
      fen: fallback,
      objective: { type: "win" },
      ai: Math.max(0, Math.min(4, level.ai)),
      player: fallbackParsed.turn,
      endless: true,
    };
  }

  const player = parsed.turn;
  let objective: ChessObjective = level.objective;
  if (objective.type === "mate") {
    const target = objective.in ?? 0;
    if (target === 1 && hasMateInOne(parsed)) objective = { type: "mate", in: 1 };
    else objective = { type: "win" };
  } else if (objective.type === "advantage") {
    const material = materialEval(parsed.b);
    const playerAdvantage = player === WHITE ? material : -material;
    if (playerAdvantage >= (objective.evalCp ?? 300)) objective = { type: "win" };
  }

  return {
    name: level.name,
    fen: level.fen,
    objective,
    ai: Math.max(0, Math.min(4, level.ai)),
    player,
    endless: true,
  };
}

/** Deterministic endless level for 101+. */
export function generateEndlessLevel(index: number): LevelEnvelope<ChessLevel> {
  return {
    id: `chess-${index}`,
    index,
    difficulty: 10,
    data: sanitizeGenerated(index, legacyGenerated(index)),
  };
}

/** Builds the playable state for a campaign level. */
export function stateFromLevel(level: ChessLevel): ChessState {
  const parsed = parseFen(level.fen);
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
    seats: [level.player, opponent(level.player)],
  };
}

export function objectiveText(objective: ChessObjective | null | undefined): string {
  if (!objective) return "Win the game";
  if (objective.type === "mate") {
    return objective.in ? `Mate in ${objective.in}` : "Deliver checkmate";
  }
  if (objective.type === "advantage") {
    return `Reach +${((objective.evalCp ?? 300) / 100).toFixed(1)} advantage`;
  }
  return "Win the game";
}

export const chessCampaign: LevelCampaign<ChessLevel> = {
  gameId: "chess",
  levels: staticLevels(
    "chess",
    LEGACY_LEVELS.map(toLevel),
    { difficulty: difficultyFor },
  ),
  generate: generateEndlessLevel,
};

export function levelConfig(index: number): ChessLevel {
  return getLevel(chessCampaign, index).data;
}

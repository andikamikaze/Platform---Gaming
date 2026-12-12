/*
 * Rock Paper Scissors race: both seats answer simultaneously; the host scores
 * the pair (win 3, draw 1, loss 0) instead of judging answers independently.
 */
import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { LABEL, MOVES, judge, type Move } from "./logic";

export interface RpsQuestion {
  round: number;
}

export const RPS_RACE: RaceDefinition<RpsQuestion, Move> = {
  rounds: 7,
  timeLimitMs: 10000,
  createQuestion(round) {
    return { round };
  },
  judge() {
    return null;
  },
  judgeRound(_question, answers) {
    const first = answers.find((entry) => entry.seat === 0)?.answer;
    const second = answers.find((entry) => entry.seat === 1)?.answer;
    if (!first || !second) {
      return answers.map((entry) => ({ seat: entry.seat, correct: false, points: 0 }));
    }
    const outcome = judge(first, second);
    return [
      { seat: 0, correct: outcome !== -1, points: outcome === 1 ? 3 : outcome === 0 ? 1 : 0 },
      { seat: 1, correct: outcome !== 1, points: outcome === -1 ? 3 : outcome === 0 ? 1 : 0 },
    ];
  },
  reveal() {
    return { answer: "rock", label: "Rock beats scissors, scissors beats paper, paper beats rock." };
  },
};

export const RPS_ADAPTER: RaceQuizAdapter<RpsQuestion, Move> = {
  prompt: () => "Pilih senjata ronde ini",
  meta: () => "Rock / Paper / Scissors - menang 3, seri 1",
  choices: () => MOVES.map((move) => ({ value: move, label: LABEL[move] })),
  answerLabel: (move) => LABEL[move],
  correctLabel: () => "lihat skor",
};

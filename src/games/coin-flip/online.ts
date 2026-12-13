import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import type { Face } from "./logic";

export interface CoinQuestion {
  result: Face;
}

export const COIN_RACE: RaceDefinition<CoinQuestion, Face> = {
  rounds: 10,
  timeLimitMs: 8000,
  createQuestion(_round, random) {
    return { result: random() < 0.5 ? "heads" : "tails" };
  },
  judge(question, answer) {
    const correct = answer === question.result;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.result, label: `Koin: ${question.result}` };
  },
};

export const COIN_ADAPTER: RaceQuizAdapter<CoinQuestion, Face> = {
  prompt: () => "Heads atau tails?",
  meta: () => "Tebak hasil koin",
  choices: () => [
    { value: "heads", label: "Heads" },
    { value: "tails", label: "Tails" },
  ],
  answerLabel: (answer) => answer,
  correctLabel: (question) => question.result,
};

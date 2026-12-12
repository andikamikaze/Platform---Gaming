import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { type SymbolId, evaluate, spinReels } from "./logic";

export interface SlotQuestion {
  symbols: SymbolId[];
  win: boolean;
  payout: number;
}

export const SLOT_RACE: RaceDefinition<SlotQuestion, boolean> = {
  rounds: 10,
  timeLimitMs: 10000,
  createQuestion(_round, random) {
    const symbols = spinReels(random);
    const payout = evaluate(symbols, 10);
    return { symbols, win: payout > 0, payout };
  },
  judge(question, answer) {
    const correct = answer === question.win;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return {
      answer: question.win,
      label: `${question.symbols.join(" | ")} \u2192 ${question.win ? `menang ${question.payout}` : "kalah"}`,
    };
  },
};

export const SLOT_ADAPTER: RaceQuizAdapter<SlotQuestion, boolean> = {
  prompt: () => "Spin berikutnya menang?",
  meta: () => "Prediksi hasil mesin",
  choices: () => [
    { value: true, label: "Menang" },
    { value: false, label: "Kalah" },
  ],
  answerLabel: (answer) => (answer ? "menang" : "kalah"),
  correctLabel: (question) => (question.win ? "menang" : "kalah"),
};

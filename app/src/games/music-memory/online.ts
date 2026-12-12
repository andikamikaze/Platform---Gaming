import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { makeSequence } from "./logic";

export interface MemoryQuestion {
  sequence: number[];
}

export const MEMORY_RACE: RaceDefinition<MemoryQuestion, string> = {
  rounds: 10,
  timeLimitMs: 12000,
  createQuestion(round, random) {
    return { sequence: makeSequence(Math.min(8, round + 2), random) };
  },
  judge(question, answer) {
    const digits = answer
      .split("")
      .map((char) => Number(char))
      .filter((value) => value >= 1 && value <= 4);
    const correct =
      digits.length === question.sequence.length &&
      digits.every((value, index) => value === question.sequence[index]);
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.sequence.join(""), label: `Urutan: ${question.sequence.join(" ")}` };
  },
};

export const MEMORY_ADAPTER: RaceQuizAdapter<MemoryQuestion, string> = {
  prompt: (question) => question.sequence.join(" "),
  meta: () => "Hafalkan urutan pad (1-4), lalu ulangi",
  text: (question) => ({
    maxLength: question.sequence.length,
    placeholder: "Ulangi urutan\u2026",
    allowed: /^[1-4]$/,
  }),
  promptHideAfterMs: () => 3000,
  answerLabel: (answer) => answer,
  correctLabel: (question) => question.sequence.join(""),
};

import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { type MathQuestion, makeQuestion } from "./logic";

export const MATH_RACE: RaceDefinition<MathQuestion, number> = {
  rounds: 10,
  timeLimitMs: 12000,
  createQuestion(round, random) {
    return makeQuestion(round, random);
  },
  judge(question, answer) {
    const correct = answer === question.answer;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.answer, label: `${question.text} ${question.answer}` };
  },
};

export const MATH_ADAPTER: RaceQuizAdapter<MathQuestion, number> = {
  prompt: (question) => question.text,
  meta: () => "Pilih jawaban yang benar",
  choices: (question) => question.options.map((value) => ({ value, label: String(value) })),
  answerLabel: (answer) => String(answer),
  correctLabel: (question) => String(question.answer),
};

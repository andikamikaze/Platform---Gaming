import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { SEGMENTS } from "./logic";

export interface WheelQuestion {
  index: number;
  options: number[];
}

function pickOptions(index: number, random: () => number): number[] {
  const pool = SEGMENTS.map((_, i) => i).filter((i) => i !== index);
  const options = [index];
  while (options.length < 4 && pool.length > 0) {
    const at = Math.floor(random() * pool.length);
    const [value] = pool.splice(at, 1);
    if (value !== undefined) options.push(value);
  }
  return options.sort(() => random() - 0.5);
}

export const WHEEL_RACE: RaceDefinition<WheelQuestion, number> = {
  rounds: 10,
  timeLimitMs: 10000,
  createQuestion(_round, random) {
    const index = Math.floor(random() * SEGMENTS.length);
    return { index, options: pickOptions(index, random) };
  },
  judge(question, answer) {
    const correct = answer === question.index;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return {
      answer: question.index,
      label: SEGMENTS[question.index]?.label ?? "?",
    };
  },
};

export const WHEEL_ADAPTER: RaceQuizAdapter<WheelQuestion, number> = {
  prompt: () => "Roda berhenti di segmen mana?",
  meta: () => "Tebak hasil putaran",
  choices: (question) =>
    question.options.map((index) => ({
      value: index,
      label: SEGMENTS[index]?.label ?? `#${index}`,
    })),
  answerLabel: (answer) => SEGMENTS[answer]?.label ?? `#${answer}`,
  correctLabel: (question) => SEGMENTS[question.index]?.label ?? "?",
};

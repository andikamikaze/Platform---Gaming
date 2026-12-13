import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { CAMPAIGN_LEVELS, levelConfig, type ShapeSorterLevel } from "./levels";

export const SHAPE_RACE: RaceDefinition<ShapeSorterLevel, number> = {
  rounds: 10,
  timeLimitMs: 12000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 59) % CAMPAIGN_LEVELS;
    return levelConfig(index);
  },
  judge(question, answer) {
    const correct = answer === question.answer;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return {
      answer: question.answer,
      label: question.bins[question.answer]?.label ?? "bin yang cocok",
    };
  },
};

export const SHAPE_ADAPTER: RaceQuizAdapter<ShapeSorterLevel, number> = {
  prompt: (question) => question.prompt,
  meta: (question) => question.hint,
  choices: (question) =>
    question.bins.map((bin, index) => ({ value: index, label: bin.sub ? `${bin.label} (${bin.sub})` : bin.label })),
  answerLabel: (answer) => `#${answer + 1}`,
  correctLabel: (question) => `#${question.answer + 1}`,
};

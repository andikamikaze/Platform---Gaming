import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { CAMPAIGN_LEVELS, levelConfig, type OddOneOutLevel } from "./levels";

export const ODD_RACE: RaceDefinition<OddOneOutLevel, number> = {
  rounds: 10,
  timeLimitMs: 12000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 47) % CAMPAIGN_LEVELS;
    return levelConfig(index);
  },
  judge(question, answer) {
    const correct = answer === question.oddIndex;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.oddIndex, label: `Item #${question.oddIndex + 1} (${question.attr})` };
  },
};

export const ODD_ADAPTER: RaceQuizAdapter<OddOneOutLevel, number> = {
  prompt: () => "Mana yang berbeda?",
  meta: (question) => `Atribut: ${question.attr}`,
  choices: (question) =>
    question.items.map((_item, index) => ({ value: index, label: `#${index + 1}` })),
  answerLabel: (answer) => `#${answer + 1}`,
  correctLabel: (question) => `#${question.oddIndex + 1}`,
};

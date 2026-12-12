import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import type { GqQuestion } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

export const GEO_RACE: RaceDefinition<GqQuestion, string> = {
  rounds: 10,
  timeLimitMs: 18000,
  createQuestion(round, random) {
    const level = levelConfig(1 + Math.floor(random() * CAMPAIGN_LEVELS));
    const questions = level.questions;
    return questions[(round - 1) % questions.length] ?? questions[0]!;
  },
  judge(question, answer) {
    const correct = answer === question.answer;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.answer, label: question.explain };
  },
};

export const GEO_ADAPTER: RaceQuizAdapter<GqQuestion, string> = {
  prompt: (question) => question.prompt,
  meta: (question) => question.hint,
  choices: (question) => question.options.map((option) => ({ value: option, label: option })),
  answerLabel: (answer) => answer,
  correctLabel: (question) => question.answer,
};

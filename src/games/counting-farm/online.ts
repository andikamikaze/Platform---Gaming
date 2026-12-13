import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { CAMPAIGN_LEVELS, KIND_LABEL, type CountingFarmLevel } from "./logic";
import { levelConfig } from "./levels";

export const COUNT_RACE: RaceDefinition<CountingFarmLevel, number> = {
  rounds: 10,
  timeLimitMs: 12000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 53) % CAMPAIGN_LEVELS;
    return levelConfig(index);
  },
  judge(question, answer) {
    const correct = answer === question.correct;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.correct, label: `${question.animals.length} hewan` };
  },
};

export const COUNT_ADAPTER: RaceQuizAdapter<CountingFarmLevel, number> = {
  prompt: (question) =>
    `Hitung ${question.target ? KIND_LABEL[question.target] : "semua hewan"}`,
  meta: () => "Pilih jumlah yang benar",
  choices: (question) => question.options.map((value) => ({ value, label: String(value) })),
  answerLabel: (answer) => String(answer),
  correctLabel: (question) => String(question.correct),
};

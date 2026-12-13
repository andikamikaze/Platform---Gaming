import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { KIND_LABELS, type PqQuestion } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const FALLBACK: PqQuestion = {
  kind: "name",
  sym: "H",
  name: "Hydrogen",
  z: 1,
  prompt: "Which element has the symbol H?",
  options: ["Hydrogen", "Helium", "Hafnium", "Holmium"],
  answer: "Hydrogen",
  hint: "The lightest element.",
  explanation: "H is Hydrogen, atomic number 1.",
};

export const PERIODIC_RACE: RaceDefinition<PqQuestion, string> = {
  rounds: 10,
  timeLimitMs: 20000,
  createQuestion(round, random) {
    for (let attempt = 0; attempt < 40; attempt += 1) {
      const level = levelConfig(1 + Math.floor(random() * CAMPAIGN_LEVELS));
      const pool = level.questions.filter(
        (question) =>
          question.options !== null &&
          question.options.length >= 2 &&
          question.options.includes(question.answer),
      );
      const pick = pool[(round - 1 + attempt) % Math.max(1, pool.length)];
      if (pick) return pick;
    }
    return FALLBACK;
  },
  judge(question, answer) {
    const correct = answer === question.answer;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.answer, label: question.explanation || question.hint };
  },
};

export const PERIODIC_ADAPTER: RaceQuizAdapter<PqQuestion, string> = {
  prompt: (question) => question.prompt,
  meta: (question) => KIND_LABELS[question.kind] ?? "Periodic table",
  choices: (question) =>
    (question.options ?? []).map((option) => ({ value: option, label: option })),
  answerLabel: (answer) => answer,
  correctLabel: (question) => question.answer,
};

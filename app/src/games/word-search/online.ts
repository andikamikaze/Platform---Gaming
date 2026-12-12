import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { CAMPAIGN_LEVELS, levelConfig, type WordSearchLevel } from "./levels";

export const SEARCH_RACE: RaceDefinition<WordSearchLevel, string> = {
  rounds: 10,
  timeLimitMs: 40000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 41) % CAMPAIGN_LEVELS;
    return levelConfig(index);
  },
  judge(question, answer) {
    const word = answer.trim().toUpperCase();
    const correct = question.words.some((entry) => entry.word.toUpperCase() === word);
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    const first = question.words[0]?.word ?? "";
    return {
      answer: first,
      label: question.words.map((entry) => entry.word).join(", "),
    };
  },
};

export const SEARCH_ADAPTER: RaceQuizAdapter<WordSearchLevel, string> = {
  prompt: (question) => question.grid.join("\n"),
  meta: (question) => `${question.theme} \u2014 ketik salah satu kata dari grid`,
  text: () => ({ maxLength: 12, placeholder: "Ketik kata\u2026", allowed: /^[a-zA-Z]$/ }),
  answerLabel: (answer) => answer.toUpperCase(),
  correctLabel: (question) => question.words[0]?.word ?? "",
};

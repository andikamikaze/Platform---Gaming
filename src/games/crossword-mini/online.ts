import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import type { CrosswordSlot } from "./logic";
import { CAMPAIGN_LEVELS, puzzleForLevel } from "./levels";

export const CROSSWORD_RACE: RaceDefinition<CrosswordSlot, string> = {
  rounds: 10,
  timeLimitMs: 30000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 31) % CAMPAIGN_LEVELS;
    const puzzle = puzzleForLevel(index);
    const slots = [...puzzle.across, ...puzzle.down].filter((slot) => slot.len >= 3);
    const pick = Math.floor(random() * slots.length);
    return slots[pick] ?? slots[0] ?? { n: 1, dir: "across", cells: [], len: 3, word: "CAT", clue: "Pet" };
  },
  judge(question, answer) {
    const correct = answer.trim().toUpperCase() === question.word.toUpperCase();
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.word, label: `${question.word} \u2014 ${question.clue}` };
  },
};

export const CROSSWORD_ADAPTER: RaceQuizAdapter<CrosswordSlot, string> = {
  prompt: (question) => `${question.clue} (${question.len} huruf, ${question.dir})`,
  meta: (question) => `Crossword mini \u00b7 #${question.n}`,
  text: (question) => ({
    maxLength: question.len,
    placeholder: "Ketik jawaban\u2026",
    allowed: /^[a-zA-Z]$/,
  }),
  answerLabel: (answer) => answer.toUpperCase(),
  correctLabel: (question) => question.word,
};

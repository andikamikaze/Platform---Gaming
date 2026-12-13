/*
 * Online race definition for charades: the host deals the same seeded riddle
 * round to every seat, players race to type the answer, and the host judges
 * with the same normalized comparison as the campaign. No Phaser, no DOM.
 */
import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import {
  ALL_WORDS,
  CATEGORY_IDS,
  MAX_TYPED,
  buildRound,
  categoryLabel,
  createSeededRandom,
  normalizeAnswer,
  type CharadesConfig,
  type CharadesRound,
} from "./logic";

/** Riddles per online match. */
export const CHARADES_RACE_ROUNDS = 8;
/** Answer window per online riddle. */
export const CHARADES_RACE_TIME_MS = 30_000;

/** The online deck is the whole legacy word bank with every clue unlocked. */
const ONLINE_CONFIG: CharadesConfig = {
  name: "Online",
  categoryPool: CATEGORY_IDS,
  difficulty: 3,
  timerSec: CHARADES_RACE_TIME_MS / 1000,
  targetCorrect: 1,
  passLimit: 0,
  bot: { clueQuality: 3, hintsPerWord: 3 },
};

export const CHARADES_RACE: RaceDefinition<CharadesRound, string> = {
  rounds: CHARADES_RACE_ROUNDS,
  timeLimitMs: CHARADES_RACE_TIME_MS,
  createQuestion(round, random) {
    // The host is the only RNG source. One draw seeds the round, then the
    // legacy seeded generator picks the word and builds the clue round.
    const seed = (Math.floor(random() * 0x100000000) ^ Math.imul(round, 0x9e3779b1)) >>> 0;
    const pick = createSeededRandom(seed);
    const word = ALL_WORDS[Math.floor(pick() * ALL_WORDS.length)];
    if (!word) throw new Error("charades: empty word bank");
    return buildRound(word, ONLINE_CONFIG, seed);
  },
  judge(question, answer) {
    const guess = normalizeAnswer(answer);
    if (!guess) return null;
    const correct = guess === normalizeAnswer(question.word.w);
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    const clue = question.clues[0];
    return {
      answer: question.word.w,
      label: clue ? `${question.word.w} \u2014 ${clue}` : question.word.w,
    };
  },
};

export const CHARADES_ADAPTER: RaceQuizAdapter<CharadesRound, string> = {
  prompt: (question) => question.clues.join(" "),
  meta: (question) => categoryLabel(question.word.cat).toUpperCase(),
  text: () => ({
    maxLength: MAX_TYPED,
    placeholder: "Ketik jawaban\u2026",
    allowed: /^[a-zA-Z]$/,
  }),
  answerLabel: (answer) => answer.toUpperCase(),
  correctLabel: (question) => question.word.w,
};

import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { DICT, MIN_LEN } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig, type WordBuilderLevel } from "./levels";

function fits(letters: string, word: string): boolean {
  const pool = letters.split("");
  for (const char of word) {
    const index = pool.indexOf(char);
    if (index < 0) return false;
    pool.splice(index, 1);
  }
  return true;
}

function sampleWord(letters: string): string {
  let best = "";
  for (const word of DICT) {
    if (word.length < MIN_LEN || !fits(letters, word)) continue;
    if (word.length > best.length) best = word;
  }
  return best || letters;
}

export const BUILDER_RACE: RaceDefinition<WordBuilderLevel, string> = {
  rounds: 10,
  timeLimitMs: 30000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 23) % CAMPAIGN_LEVELS;
    return levelConfig(index);
  },
  judge(question, answer) {
    const word = answer.trim().toUpperCase();
    const correct = word.length >= MIN_LEN && DICT.includes(word) && fits(question.letters, word);
    return { correct, points: correct ? word.length * 10 : 0 };
  },
  reveal(question) {
    const sample = sampleWord(question.letters);
    return { answer: sample, label: `Contoh: ${sample}` };
  },
};

export const BUILDER_ADAPTER: RaceQuizAdapter<WordBuilderLevel, string> = {
  prompt: (question) => `Susun kata dari: ${question.letters.split("").join(" ")}`,
  meta: (question) => `${question.theme} \u2014 ${question.clue}`,
  text: (question) => ({
    maxLength: question.letters.length,
    placeholder: "Ketik kata\u2026",
    allowed: /^[a-zA-Z]$/,
  }),
  answerLabel: (answer) => answer.toUpperCase(),
  correctLabel: (question) => sampleWord(question.letters),
};

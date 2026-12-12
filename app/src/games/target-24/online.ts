/*
 * Target 24 race: the same four numbers for everyone, but the answer is the
 * expression that reaches 24. Options are generated from solvable variants so
 * the shared race scene can render it as multiple choice.
 */
import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import { TARGET, solveExpr } from "./logic";
import { levelConfig, target24Campaign } from "./levels";

const CAMPAIGN_LEVELS = target24Campaign.levels.length;

export interface T24RaceQuestion {
  nums: number[];
  options: string[];
  answer: string;
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const a = copy[index];
    const b = copy[swap];
    if (a === undefined || b === undefined) continue;
    copy[index] = b;
    copy[swap] = a;
  }
  return copy;
}

export const TARGET24_RACE: RaceDefinition<T24RaceQuestion, string> = {
  rounds: 10,
  timeLimitMs: 45000,
  createQuestion(round, random) {
    const level = levelConfig(1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 13) % CAMPAIGN_LEVELS);
    const nums = level.numbers.slice(0, 4);
    const answer = solveExpr(nums, TARGET) || `${nums.join(" + ")}`;
    const options = new Set<string>([answer]);
    for (const target of [25, 23, 26, 20, 12, 30]) {
      if (options.size >= 4) break;
      const alt = solveExpr(nums, target);
      if (alt) options.add(alt);
    }
    let extra = 1;
    while (options.size < 4) {
      options.add(`${answer} + ${extra}`);
      extra += 1;
    }
    return { nums, options: shuffle([...options], random), answer };
  },
  judge(question, answer) {
    const correct = answer === question.answer;
    return { correct, points: correct ? 150 : 0 };
  },
  reveal(question) {
    return { answer: question.answer, label: `${question.answer} = 24` };
  },
};

export const TARGET24_ADAPTER: RaceQuizAdapter<T24RaceQuestion, string> = {
  prompt: (question) => `Buat 24 dari ${question.nums.join(", ")}`,
  meta: () => "Pilih ekspresi yang bernilai 24",
  choices: (question) => question.options.map((option) => ({ value: option, label: option })),
  answerLabel: (answer) => answer,
  correctLabel: (question) => question.answer,
};

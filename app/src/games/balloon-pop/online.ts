/*
 * Balloon Pop race: the same level balloons for everyone, but the task is to
 * count the target colour instead of popping in real time. Realtime popping
 * belongs to the WebRTC batch.
 */
import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import type { BalloonColor, BalloonItem } from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

export interface BalloonQuestion {
  target: BalloonColor;
  items: readonly BalloonItem[];
  options: number[];
  correct: number;
}

function optionsFor(correct: number): number[] {
  const pool = new Set<number>([correct]);
  for (const candidate of [correct + 1, correct - 1, correct + 2, correct - 2]) {
    if (candidate >= 0) pool.add(candidate);
    if (pool.size >= 4) break;
  }
  return [...pool].slice(0, 4).sort((a, b) => a - b);
}

export const BALLOON_RACE: RaceDefinition<BalloonQuestion, number> = {
  rounds: 10,
  timeLimitMs: 12000,
  createQuestion(round, random) {
    const index = 1 + (Math.floor(random() * CAMPAIGN_LEVELS) + round * 61) % CAMPAIGN_LEVELS;
    const level = levelConfig(index);
    const correct = level.items.filter((item) => item.color === level.target).length;
    return { target: level.target, items: level.items, options: optionsFor(correct), correct };
  },
  judge(question, answer) {
    const correct = answer === question.correct;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.correct, label: `${question.correct} balon ${question.target}` };
  },
};

export const BALLOON_ADAPTER: RaceQuizAdapter<BalloonQuestion, number> = {
  prompt: (question) =>
    `Hitung balon ${question.target}: ${question.items
      .map((item) => (item.rocket ? "\u{1F680}" : item.color ?? "?"))
      .join(" ")}`,
  meta: () => "Hitung hanya warna target (rocket bukan balon)",
  choices: (question) => question.options.map((value) => ({ value, label: String(value) })),
  answerLabel: (answer) => String(answer),
  correctLabel: (question) => String(question.correct),
};

/*
 * Blackjack decision race: every player sees the same hand and dealer up
 * card and picks the basic-strategy action. Cards and strategy come from the
 * existing blackjack rules, so the race trains the same engine.
 */
import type { RaceDefinition } from "../../core/rooms/race-room";
import type { RaceQuizAdapter } from "../../core/rooms/race-quiz";
import {
  type BlackjackAction,
  type Card,
  basicStrategy,
  cardText,
  handValue,
  makeDeck,
  shuffle,
  upValue,
} from "./logic";

export interface BjQuestion {
  cards: Card[];
  dealerUp: Card;
  canDouble: boolean;
  answer: BlackjackAction;
}

export const BJ_RACE: RaceDefinition<BjQuestion, BlackjackAction> = {
  rounds: 10,
  timeLimitMs: 15000,
  createQuestion(_round, random) {
    const deck = shuffle(makeDeck(), random);
    const cards = [deck[0]!, deck[1]!];
    const dealerUp = deck[2]!;
    const canDouble = random() < 0.5;
    return {
      cards,
      dealerUp,
      canDouble,
      answer: basicStrategy(cards, upValue(dealerUp), canDouble),
    };
  },
  judge(question, answer) {
    const correct = answer === question.answer;
    return { correct, points: correct ? 100 : 0 };
  },
  reveal(question) {
    return { answer: question.answer, label: `Basic strategy: ${question.answer}` };
  },
};

export const BJ_ADAPTER: RaceQuizAdapter<BjQuestion, BlackjackAction> = {
  prompt: (question) =>
    `Tangan ${question.cards.map(cardText).join(" ")} (${handValue(question.cards).total}) vs dealer ${cardText(question.dealerUp)}`,
  meta: () => "Pilih aksi terbaik menurut basic strategy",
  choices: (question) => [
    { value: "hit", label: "Hit" },
    { value: "stand", label: "Stand" },
    ...(question.canDouble ? [{ value: "double" as const, label: "Double" }] : []),
  ],
  answerLabel: (answer) => answer,
  correctLabel: (question) => question.answer,
};

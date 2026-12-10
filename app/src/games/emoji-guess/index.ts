import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { EmojiGuessScene } from "./scene";

class EmojiGuessGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: EmojiGuessScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new EmojiGuessScene(shell);
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    const action = (label: string, run: () => void, variant?: "primary"): DialogAction => ({
      label,
      variant,
      onClick: run,
    });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheat runs are marked assisted and are not saved as progress.",
      }),
      actions: [
        action("Reveal answer", () => this.scene.revealCheat()),
        action("Solve this card", () => this.scene.solveCheat(), "primary"),
        action("Free letter", () => this.scene.freeLetterCheat()),
        action("Refill tries", () => this.scene.refillTriesCheat()),
      ],
    });
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Desktop", [
      "Type the word with your keyboard, then press Enter (or click Go).",
      "? reveals a letter · Backspace deletes one character.",
      "Help, Cheats, Pause and Restart live in the top bar; Esc closes dialogs or pauses.",
    ]),
    section("Mobile", [
      "Tap the on-screen keys, then Go.",
      "The pad adds Hint, Keys, Del and Guess; Keys toggles the on-screen keyboard.",
    ]),
    section("Rules", [
      "Each card shows two pictograms - combine them into one compound word.",
      "5 guesses and 2 hints per card. A hint reveals one hidden letter.",
      "Run out of guesses and the answer is revealed: retry the card or move on.",
      "Clear a card to unlock the next one. Progress is saved in this browser.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy cards.",
      "Level 101+ is a deterministic endless generator from the same card bank.",
      "Progress and the best cleared count are saved in gamespace.v2.emoji-guess.",
    ]),
  );
}

export const emojiGuessGame: GameDefinition = {
  meta: {
    id: "emoji-guess",
    name: "Emoji Guess",
    category: "trivia",
    catLabel: "Trivia",
    description:
      "Two pictograms, one word - solve as many as you can. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "cleared", label: "CLEARED", initial: "0" },
      { key: "tries", label: "TRIES", initial: "5" },
      { key: "hints", label: "HINTS", initial: "2" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint" },
        { id: "keys", label: "Keys", variant: "ghost" },
        { id: "back", label: "Del", variant: "ghost" },
        { id: "enter", label: "Guess", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new EmojiGuessGame(shell);
  },
};

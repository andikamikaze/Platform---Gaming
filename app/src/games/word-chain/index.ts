import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { WordChainScene } from "./scene";

class WordChainGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WordChainScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new WordChainScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const cheat = (label: string, run: () => void, variant?: "primary"): DialogAction => ({
      label,
      variant,
      onClick: run,
    });

    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheats are for practice: they flag the round and stop best-score saving.",
      }),
      actions: [
        cheat("Reveal a word", () => this.scene.revealCheat()),
        cheat("Auto-play", () => this.scene.autoplayCheat()),
        cheat("+15 seconds", () => this.scene.timeCheat()),
        cheat("Freeze timer", () => this.scene.freezeCheat()),
        cheat("+2 skips", () => this.scene.skipsCheat(), "primary"),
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
    section("Goal", [
      "Build a word chain: every word must start with the last letter of the word before it.",
      "Reach the chain target to clear the level. The first word is dealt for you.",
      "Words must be at least 3 letters, come from the built-in 359-word list and never repeat in a chain.",
      "Run out of time, or reach a letter with no unused word, and the round ends.",
    ]),
    section("Scoring", [
      "10 points per letter for a word you type.",
      "A skip auto-plays a valid word for +5 and uses one skip.",
      "Two misses on the same turn start revealing letters of a safe word.",
      "Best score is saved when you clear a level without cheats.",
    ]),
    section("Desktop", [
      "Just type: letters fill the word, Enter adds it, Backspace deletes.",
      "Click the last tile to seed the next word with its final letter.",
      "H help, C cheats, P or Esc pause, R restart (header buttons do the same).",
    ]),
    section("Mobile", [
      "Tap the on-screen keys, then Add. Keys toggles the keyboard.",
      "The pad holds Hint, Keys, Skip and Add.",
      "Pause freezes the countdown; it resumes where it stopped.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign.",
      "Level 101+ is a deterministic endless generator that keeps tightening the clock.",
      "Progress, unlocked level and best score are saved on this device.",
    ]),
  );
}

export const wordChainGame: GameDefinition = {
  meta: {
    id: "word-chain",
    name: "Word Chain",
    category: "words",
    catLabel: "Word",
    description:
      "Link words head-to-tail and complete the chain before time or links run out. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "chain", label: "CHAIN", initial: "1/8" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "skips", label: "SKIPS", initial: "2" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "time", label: "TIME", initial: "20s" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "keys", label: "Keys", variant: "ghost" },
        { id: "skip", label: "Skip", variant: "ghost" },
        { id: "add", label: "Add", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new WordChainGame(shell);
  },
};

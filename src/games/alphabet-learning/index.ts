/*
 * Alphabet Learning game definition: wires the legacy lesson rules into the
 * shared GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser scene.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { AlphabetLearningScene } from "./scene";

class AlphabetLearningGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: AlphabetLearningScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new AlphabetLearningScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
    });
    this.scenes = [this.scene];
  }

  shouldShowHelp(): boolean {
    return this.scene.shouldShowHelp();
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  newGame(): void {
    this.scene.newGame();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    this.scene.markHelpSeen();
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    const scene = this.scene;
    this.shell.showCheats(() => ({
      note: "Cheats are free helpers in this solo learning game - they never block progress.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("reveal", "Reveal answer", scene.isRevealOn(), () => scene.toggleReveal()),
          cheatToggle("auto", "Auto answer", scene.isAutoOn(), () => scene.toggleAuto()),
          cheatToggle("sound", "Sound", scene.isSoundOn(), () => scene.toggleSound()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("skip", "Skip question", () => scene.skipCheat()),
          cheatAction("learn", "Learn 5 letters", () => scene.learnCheat()),
          cheatAction("win", "Win now", () => scene.winCheat(), { variant: "primary" }),
          cheatAction("clear", "Turn all off", () => scene.clearCheats()),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {
    for (const name of ["help", "cheats", "result"]) this.shell.hideDialog(name);
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Clear a level by answering its target number of questions correctly.",
      "Wrong answers cost a slip but never end the level - try the same question again.",
      "Every question has exactly one correct answer.",
    ]),
    section("Question types", [
      "Match letters, switch upper/lower case, find the next or previous letter.",
      "Fill a missing letter, name a letter, or find the first letter of a word.",
      "Pick the word that starts with a letter, sort vowels and consonants, or trace a letter.",
    ]),
    section("Desktop", [
      "Keys 1-4 pick an answer; arrow keys move the focus.",
      "H help, C cheats, R restart, S sound, P pause, Esc closes dialogs.",
      "On a tracing question, drag the mouse along the dashed strokes; Backspace clears.",
    ]),
    section("Mobile", [
      "Tap an answer, or use the pad: arrows move, Pick answers, Hint helps, Skip passes.",
      "The tracing pad follows a finger or mouse; 70% coverage passes.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy lesson sets.",
      "Level 101+ continues with the deterministic endless generator.",
      "Progress and the best level are saved in gamespace.v2.alphabet-learning.",
    ]),
  );
}

export const alphabetLearningGame: GameDefinition = {
  meta: {
    id: "alphabet-learning",
    name: "Alphabet Learning",
    category: "educational",
    catLabel: "Educational",
    description:
      "Learn every letter: match shapes, upper and lower case, A-Z order, words, names and tracing. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "progress", label: "PROGRESS", initial: "0/8" },
      { key: "slips", label: "SLIPS", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "Pick", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "skip", label: "Skip", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    const game = new AlphabetLearningGame(shell);
    if (game.shouldShowHelp()) game.help();
    return game;
  },
};

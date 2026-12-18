import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { LIVES } from "./logic";
import { GuessWhoScene } from "./scene";

class GuessWhoGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: GuessWhoScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new GuessWhoScene(shell, {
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

  newGame(): void {
    this.scene.newGame();
  }

  help(): void {
    this.shell.hideDialog("cheats");
    if (this.shell.isPaused()) this.shell.setPaused(false);
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    if (this.shell.isPaused()) this.shell.setPaused(false);
    this.shell.showCheats({
      note: "Cheats help you learn a case; progress still counts like the legacy game.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("clues", "Reveal all clues", () => {
            this.shell.hideDialog("cheats");
            this.scene.revealAllClues();
          }),
          cheatAction("answer", "Mark the right answer", () => {
            this.shell.hideDialog("cheats");
            this.scene.markAnswer();
          }),
          cheatAction("solve", "Solve this level", () => {
            this.shell.hideDialog("cheats");
            this.scene.solveLevel();
          }),
          cheatAction("life", "Restore one life", () => {
            this.shell.hideDialog("cheats");
            this.scene.restoreLife();
          }),
        ]),
      ],
    });
  }

  destroy(): void {}

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Name the hidden animal from the clues it leaves behind. Guess Who is singleplayer - there is no opponent, AI or bot.",
    ]),
    section("Desktop", [
      "Click an animal name or press 1-4 to guess.",
      "Press M or use More clues to reveal another hint.",
      "H help \u00b7 C cheats \u00b7 P/Esc pause \u00b7 R restart level.",
    ]),
    section("Mobile", [
      "Tap a name to guess. Use More clues above the board and the HUD icons for help, cheats and pause.",
      "The touch pad's D-pad selects an answer, Guess submits it and More clues reveals a hint.",
    ]),
    section("Rules", [
      "Each level shows one clue about a hidden animal and four possible names.",
      `A wrong guess costs one life and unlocks another clue; you have ${LIVES} lives per level.`,
      "Clear level 100 to unlock endless generated cases from level 101+.",
    ]),
    section("Campaign", [
      "100 handcrafted animal cases, then a deterministic endless generator.",
      "Progress and your best score are saved automatically in gamespace.v2.guess-who.",
    ]),
    h("p", { text: "Press H to reopen this guide" }),
  );
}

export const guessWhoGame: GameDefinition = {
  meta: {
    id: "guess-who",
    name: "Guess Who",
    category: "educational",
    catLabel: "Educational",
    description:
      "Read the clues and name the hidden animal across 100 campaign levels, then endless 101+ cases.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "clue", label: "CLUE", initial: "1/3" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "more", label: "More clues", variant: "ghost" },
        { id: "guess", label: "Guess", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new GuessWhoGame(shell);
  },
};

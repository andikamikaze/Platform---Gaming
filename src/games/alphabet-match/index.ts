/*
 * Alphabet Match game definition: wires the legacy letter-picture rules into
 * the shared GameShell (HUD chips, dialogs, pause, touch pad) and the Phaser
 * scene. Single player, no hidden information.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { AlphabetMatchScene } from "./scene";

class AlphabetMatchGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: AlphabetMatchScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new AlphabetMatchScene(shell, {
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
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.hideDialog("help");
    this.shell.showCheats(() => ({
      note: "Casual helpers from the legacy game. They never block progress.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("reveal", "Reveal picture names", this.scene.isRevealOn(), () => this.scene.toggleReveal()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("pair", "Match one pair (+1 score)", () => this.scene.cheatPair()),
          cheatAction("clear", "Clear this level", () => this.scene.cheatClear()),
          cheatAction("hint", "Hint", () => this.scene.hint()),
        ]),
      ],
    }));
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "Pair every letter with the picture whose word starts with it.",
      "A correct match scores a point; a wrong one counts as a miss.",
      "Clear every pair to advance. Levels 1-100 are handcrafted; level 101+ is endless.",
    ]),
    section("Desktop", [
      "Click a letter, then its picture. Hover a picture to see its name.",
      "Arrow keys move the cursor, Enter or Space picks, Backspace deselects.",
      "H help, C cheats, I hint, R restart, P pause.",
    ]),
    section("Mobile", [
      "Tap a letter, then the matching picture.",
      "The pad arrows move the cursor; Pick activates it and Hint highlights a pair.",
    ]),
    section("Campaign", [
      "100 handcrafted letter sets, followed by a deterministic endless generator from 101.",
      "Best level and best score are saved automatically in gamespace.v2.alphabet-match.",
    ]),
  );
}

export const alphabetMatchGame: GameDefinition = {
  meta: {
    id: "alphabet-match",
    name: "Alphabet Match",
    category: "kids",
    catLabel: "Kids",
    description:
      "Pair each letter with the picture whose word starts with it. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "misses", label: "MISSES", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "Pick", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new AlphabetMatchGame(shell);
  },
};

import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { NutsSortScene } from "./scene";

class NutsSortGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: NutsSortScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new NutsSortScene(shell, {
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
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    // Legacy dialog actions closed the menu before running, so keep that order.
    const run = (action: () => void): (() => void) => () => {
      this.shell.hideDialog("cheats");
      action();
    };
    this.shell.showCheats({
      note: "Hints and extra bolts are limited per level. Cheat wins still unlock the next level.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("hint", "Hint a move", run(() => this.scene.hintCheat())),
          cheatAction("bolt", "Add an empty bolt", run(() => this.scene.addBoltCheat())),
          cheatAction("symbols", "Toggle symbols", run(() => this.scene.toggleSymbolsCheat())),
          cheatAction("undo", "Undo a move", run(() => this.scene.undoCheat())),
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
      "Gather every color on one bolt: four nuts of the same color, with the other bolts empty.",
      "Tap a bolt to pick up its TOP nut, then tap another bolt with free space to place it.",
      "Any nut fits on any bolt while there is room, so plan the free space.",
    ]),
    section("Stars & limits", [
      "Three stars: finish within par +20% moves. Two stars: par +50%. One star: within the move limit.",
      "Some levels have a time limit. The clock stops while paused or while a dialog is open.",
      "Stuck? Undo, add an empty bolt (limited) or use a hint (three per level).",
    ]),
    section("Desktop", [
      "Click bolts, or use arrow keys and Enter/Space. 1-9 jump to a bolt.",
      "U undo, A add bolt, I hint, S symbols, R retry, N next level after a win.",
      "H opens help, C opens cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap bolts directly, or use the pad: arrows move the cursor, Select picks and places.",
      "The pad also has Undo, Hint and Add bolt.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted; 101+ is an endless generated campaign that is always solvable.",
      "Progress, stars and best moves are saved automatically.",
    ]),
  );
}

export const nutsSortGame: GameDefinition = {
  meta: {
    id: "nuts-sort",
    name: "Nuts Sort",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Sort nuts onto bolts: pick the top nut and stack matching colors. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "mode", label: "MODE", initial: "CAMPAIGN" },
      { key: "stars", label: "STARS", initial: "☆☆☆" },
      { key: "moves", label: "MOVES", initial: "0/0" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "par", label: "PAR", initial: "0" },
      { key: "hints", label: "HINT", initial: "3" },
      { key: "adds", label: "ADD", initial: "1" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "act", label: "Select", variant: "primary" },
        { id: "undo", label: "Undo", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "add", label: "Add", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new NutsSortGame(shell);
  },
};

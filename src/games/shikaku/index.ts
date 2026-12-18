import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { ShikakuScene } from "./scene";

class ShikakuGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ShikakuScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ShikakuScene(shell, {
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
    this.shell.showCheats({
      note: "Cheat runs are not saved as personal bests. Hints still count against the score.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("solution", "Solution overlay (toggle)", () => {
            this.shell.hideDialog("cheats");
            this.scene.toggleSolution();
          }),
          cheatAction("hint", "Hint next box", () => {
            this.shell.hideDialog("cheats");
            this.scene.hintCheat();
          }),
          cheatAction("step", "Place one correct box", () => {
            this.shell.hideDialog("cheats");
            this.scene.stepCheat();
          }),
          cheatAction("solve", "Solve level", () => {
            this.shell.hideDialog("cheats");
            this.scene.solveCheat();
          }, { variant: "primary" }),
          cheatAction("skip", "Skip level", () => {
            this.shell.hideDialog("cheats");
            this.scene.skipCheat();
          }),
        ]),
      ],
    });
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
      "Split the whole grid into rectangles.",
      "Every box must hold exactly one number, and the box area (in cells) must equal that number.",
      "Boxes cannot overlap, and the board is complete when every cell is covered.",
    ]),
    section("Placing", [
      "Drag from one corner cell to the opposite corner, or tap two corner cells.",
      "The preview turns green/blue when the box is legal and red when it is not.",
      "Erase mode removes a box you placed; Undo steps back one box.",
    ]),
    section("Desktop", [
      "Arrows or WASD move the cursor, Enter/Space marks a corner.",
      "U undo, B clear the board, X erase, I hint, R restart, N next level after a win.",
      "H opens help, C opens cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Drag with one finger, or use the pad: arrows move, Select marks a corner.",
      "The pad also has Undo, Erase, Hint and Clear.",
    ]),
    section("Score and campaign", [
      "Score rewards fewer moves, a faster finish and fewer hints.",
      "Best score per level is saved on this device.",
      "Levels 1-100 are handcrafted; 101+ is a deterministic endless campaign.",
    ]),
  );
}

export const shikakuGame: GameDefinition = {
  meta: {
    id: "shikaku",
    name: "Shikaku",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Split the grid into rectangles: one number per box, box area equals the number. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "size", label: "GRID", initial: "5\u00d75" },
      { key: "boxes", label: "BOXES", initial: "0/0" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "time", label: "TIME", initial: "0:00" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "act", label: "Select", variant: "primary" },
        { id: "undo", label: "Undo", variant: "ghost" },
        { id: "erase", label: "Erase", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "clear", label: "Clear", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new ShikakuGame(shell);
  },
};

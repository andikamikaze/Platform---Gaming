import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PetdokuScene } from "./scene";

class PetdokuGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PetdokuScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PetdokuScene(shell, {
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
    const scene = this.scene;
    this.shell.showCheats({
      note: "Cheat runs are marked assisted and are not saved as a best time.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("hint", "Hint a safe pet", () => {
            this.shell.hideDialog("cheats");
            scene.hintCheat();
          }),
          cheatAction("place", "Place a safe pet", () => {
            this.shell.hideDialog("cheats");
            scene.safeCheat();
          }),
          cheatAction("xray", "Toggle x-ray", () => {
            this.shell.hideDialog("cheats");
            scene.xrayCheat();
          }),
          cheatAction("undo", "Undo last pet", () => {
            this.shell.hideDialog("cheats");
            scene.undoCheat();
          }),
          cheatAction(
            "solve",
            "Solve level",
            () => {
              this.shell.hideDialog("cheats");
              scene.solveCheat();
            },
            { variant: "primary" },
          ),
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
    section("Rules", [
      "Place all six pets on the 6x6 grid. Some campaign levels start with fixed pets.",
      "Exactly one pet per row and one per column.",
      "Pets may never touch - sides or diagonals.",
      "Color budgets: brown <= 2, grey <= 1, white <= 2, orange <= 1.",
      "Each pet is used once. Every level is solvable.",
    ]),
    section("Desktop", [
      "1-6 pick a pet, arrows or WASD move the cursor, Enter/Space places.",
      "Click a cell to place, right-click or Backspace to remove.",
      "H help, C cheats, P pause, R restart, Esc deselect.",
    ]),
    section("Mobile", [
      "Tap a pet, then tap a cell - or use the pad: d-pad moves, Place and Erase act.",
      "Cheats and Pause are in the top bar.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy levels.",
      "Level 101+ is a deterministic endless generator.",
      "Progress and the best time are saved automatically in gamespace.v2.petdoku.",
    ]),
  );
}

export const petdokuGame: GameDefinition = {
  meta: {
    id: "petdoku",
    name: "Petdoku",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Place six pets on a 6x6 grid: one per row, one per column, never touching. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "placed", label: "PLACED", initial: "0/6" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "assist", label: "ASSIST", initial: "clean" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "place", label: "Place", variant: "primary" },
        { id: "erase", label: "Erase", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new PetdokuGame(shell);
  },
};

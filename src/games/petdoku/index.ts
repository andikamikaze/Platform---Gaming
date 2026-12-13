import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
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

  help(): void {
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheat runs are marked assisted and are not saved as a best time.",
      }),
      actions: [
        { label: "Hint a safe pet", onClick: () => this.scene.hintCheat() },
        { label: "Place a safe pet", onClick: () => this.scene.safeCheat() },
        { label: "Toggle x-ray", onClick: () => this.scene.xrayCheat() },
        { label: "Undo last pet", onClick: () => this.scene.undoCheat() },
        { label: "Solve level", variant: "primary", onClick: () => this.scene.solveCheat() },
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

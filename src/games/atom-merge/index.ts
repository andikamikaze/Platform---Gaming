import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { ELEMENTS } from "./logic";
import { AtomMergeScene } from "./scene";

class AtomMergeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: AtomMergeScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new AtomMergeScene(shell, {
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
    this.shell.showCheats(() => {
      const state = this.scene.cheatState();
      return {
        sections: [
          cheatSection(
            "elements",
            "Set next drop",
            ELEMENTS.map((spec, index) =>
              cheatAction(`el-${index}`, spec.symbol, () => this.scene.setNextElement(index), {
                variant: state.override === index ? "primary" : undefined,
              }),
            ),
          ),
          cheatSection("toggles", "Toggles", [
            cheatToggle("gravity", "Low gravity", state.lowGrav, () => this.scene.toggleLowGravity()),
            cheatToggle("shield", "Overflow shield", state.shield, () => this.scene.toggleShield()),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("above", "Clear above line", () => this.scene.clearAboveLine()),
            cheatAction("arena", "Clear arena", () => this.scene.clearArena()),
            cheatAction("win", "Win now", () => {
              this.shell.hideDialog("cheats");
              this.scene.winNow();
            }),
            cheatAction("hint", "Hint", () => {
              this.shell.hideDialog("cheats");
              this.scene.showHint();
            }),
          ]),
        ],
      };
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
      "Merge matching atoms: H -> He -> Li -> Be -> B -> C.",
      "Reach the level goal element to clear the level; letting atoms rest above the red line loses.",
      "100 handcrafted campaign levels, then endless 101+ generated levels.",
    ]),
    section("Controls", [
      "Move the pointer or drag to aim, release/click to drop.",
      "Left/Right aim, Space or Enter drops.",
      "I hint, R restart, N next level after a win, H help, C cheats.",
      "P or Esc pauses, Esc also closes dialogs.",
    ]),
    section("Mobile", [
      "Drag anywhere in the arena and release to drop.",
      "The pad aims with the arrows and drops with the Drop button.",
    ]),
    section("Campaign", [
      "Progress and best scores are saved automatically in gamespace.v2.atom-merge.",
      "Clear level 100 to keep the endless generator going from 101.",
    ]),
  );
}

export const atomMergeGame: GameDefinition = {
  meta: {
    id: "atom-merge",
    name: "Atom Merge",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Drop and merge atoms through 100 handcrafted campaign levels, then an endless 101+ generator.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "goal", label: "GOAL", initial: "He" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "drop", label: "DROP", initial: "H" },
      { key: "next", label: "NEXT", initial: "H" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "drop", label: "Drop", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new AtomMergeGame(shell);
  },
};

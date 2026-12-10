import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { DialogAction, GameShell } from "../../shell/GameShell";
import { FruitSliceScene } from "./scene";
import type { CheatKey } from "./session";

class FruitSliceGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: FruitSliceScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new FruitSliceScene(shell, {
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
    const scene = this.scene;
    const cheats = scene.cheatState;
    const toggle = (key: CheatKey, label: string): DialogAction => ({
      label: `${label}: ${cheats[key] ? "ON" : "OFF"}`,
      close: false,
      onClick: () => {
        scene.toggleCheat(key);
        this.cheats();
      },
    });
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheat runs are not saved as campaign progress or best score.",
      }),
      actions: [
        toggle("lives", "Infinite lives"),
        toggle("noBomb", "No bombs"),
        toggle("slow", "Slow motion"),
        toggle("wide", "Wide blade"),
        toggle("auto", "Auto slice"),
        toggle("double", "Double points"),
        {
          label: "+50 points",
          close: false,
          onClick: () => {
            scene.cheatScore();
            this.cheats();
          },
        },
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
      "Slice the flying fruit to reach the target score before the level ends.",
      "Every bomb you slice and every fruit that falls off the bottom costs a life. Lose all three lives and the level fails.",
      "Clear a level to unlock the next one. Levels 1-100 are handcrafted; 101+ is the endless generated campaign.",
    ]),
    section("Controls", [
      "Drag the mouse or a finger across fruit to slice everything the blade crosses.",
      "WASD / arrow keys move the blade, Space slices. H help, C cheats, P pause, R restart, K hint.",
      "Touch pad: the d-pad moves the blade, Slice cuts, Hint rings the next fruit.",
    ]),
    section("Scoring", [
      "Apple and orange are worth 10 points, melon 15.",
      "Slice again within 0.9s to chain a combo: every extra combo step adds +5 points.",
      "The best score is saved locally in gamespace.v2.fruit-slice.",
    ]),
    h("p", { text: "Press H to reopen this guide." }),
  );
}

export const fruitSliceGame: GameDefinition = {
  meta: {
    id: "fruit-slice",
    name: "Fruit Slice",
    category: "action",
    catLabel: "Action",
    description:
      "Slice flying fruit, dodge bombs and chain combos across 100 handcrafted levels plus an endless generated campaign.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "target", label: "TARGET", initial: "60" },
      { key: "lives", label: "LIVES", initial: "\u2665\u2665\u2665" },
      { key: "combo", label: "COMBO", initial: "\u2013" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "slice", label: "Slice", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new FruitSliceGame(shell);
  },
};

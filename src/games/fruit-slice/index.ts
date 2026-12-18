import { h } from "../../app/dom";
import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { FruitSliceScene } from "./scene";

class FruitSliceGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: FruitSliceScene;

  constructor(shell: GameShell, mainMenu?: MainMenuHost) {
    this.shell = shell;
    this.scene = new FruitSliceScene(shell, {
      onHelp: () => this.help(),
      onCheats: () => this.cheats(),
      onMenu: () => mainMenu?.show(),
    });
    this.scenes = [this.scene];
  }

  menu(): GameMenuData {
    return this.scene.menuData();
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
    const scene = this.scene;
    this.shell.showCheats(() => {
      const cheats = scene.cheatState;
      return {
        note: "Cheat runs are not saved as campaign progress or Target Run best score/time.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("lives", "Infinite lives", cheats.lives, () => scene.toggleCheat("lives")),
            cheatToggle("noBomb", "No bombs", cheats.noBomb, () => scene.toggleCheat("noBomb")),
            cheatToggle("slow", "Slow motion", cheats.slow, () => scene.toggleCheat("slow")),
            cheatToggle("wide", "Wide blade", cheats.wide, () => scene.toggleCheat("wide")),
            cheatToggle("auto", "Auto slice", cheats.auto, () => scene.toggleCheat("auto")),
            cheatToggle("double", "Double points", cheats.double, () => scene.toggleCheat("double")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("score", "+50 points", () => scene.cheatScore()),
          ]),
        ],
      };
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
      "Target Run: hold the left button and slice fruit to climb to the target score (5,000 by default). Slicing a bomb costs a life; a missed fruit costs nothing.",
      "Campaign: clear the level's target before losing all lives. Levels 1-100 are handcrafted; 101+ is the endless generated campaign.",
      "The GAME.EXE menu lets you switch between Target Run and Campaign, or reopen Settings and this guide, at any time.",
    ]),
    section("Controls", [
      "Hold the left mouse button and drag across fruit to slice everything the blade crosses. Releasing the button stops the swipe.",
      "WASD / arrow keys move the blade, Space slices. H help, C cheats, P pause, R restart, K hint.",
      "Touch pad: the d-pad moves the blade, Slice cuts, Hint rings the next fruit.",
    ]),
    section("Scoring", [
      "Target Run fruit: strawberry/orange/apple 10, banana 15, pineapple 20, watermelon 25.",
      "Multi-cut: 3 fruit in one swipe +10, 4 fruit +25, 5 or more +50. A combo cut every 5th fruit adds +10.",
      "Campaign keeps its own combo: slice again within 0.9s and every extra combo step adds +5.",
      "Target Run settings (target, lives, sound, reduced motion, blade color) and best score/time are saved locally in gamespace.v2.fruit-slice.",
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
      "Slice flying fruit in Target Run or across 100 handcrafted campaign levels plus an endless generated campaign.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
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
  create({ shell, mainMenu }) {
    return new FruitSliceGame(shell, mainMenu);
  },
};

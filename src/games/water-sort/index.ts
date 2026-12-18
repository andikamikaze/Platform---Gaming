import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { WaterSortScene } from "./scene";

class WaterSortGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: WaterSortScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new WaterSortScene(shell, {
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
    const run = (action: () => void): void => {
      action();
      this.shell.hideDialog("cheats");
    };
    this.shell.showCheats({
      note: "Cheat runs are not saved as personal bests. Extra bottles and tidying cost the record too.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("hint", "Hint best move", () => run(() => this.scene.hintCheat())),
          cheatAction("step", "Play 1 correct move", () => run(() => this.scene.stepCheat())),
          cheatAction("auto", "Auto-solve (toggle)", () => run(() => this.scene.toggleAutoCheat())),
          cheatAction("bottle", "Extra empty bottle", () =>
            run(() => this.scene.extraBottleCheat()),
          ),
          cheatAction("tidy", "Tidy one color", () => run(() => this.scene.tidyColorCheat())),
          cheatAction("skip", "Skip level", () => run(() => this.scene.skipLevelCheat()), {
            variant: "primary",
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
      "Sort every color: each bottle ends up holding four units of one color, or nothing at all.",
      "Tap a bottle to pick up its top color, then tap another bottle to pour.",
      "A pour is legal onto the same color or into an empty bottle.",
    ]),
    section("Desktop", [
      "Click bottles, or move the cursor with the arrow keys and press Enter/Space to pick and pour.",
      "1-9 jump straight to a bottle. U undo, I hint, R retry, N next level after a win.",
      "H opens help, C opens cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap bottles directly, or use the pad: arrows move the cursor, Select pours, Undo steps back.",
    ]),
    section("Cheats", [
      "Hint, one correct move, auto-solve, extra bottles, tidy one color and skip level live in Cheats.",
      "Hints and cheats flag the run, so it is not recorded as a personal best.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted; 101+ are endless generated deals that are always solvable.",
      "Progress is saved automatically in the gamespace.v2.water-sort namespace.",
    ]),
  );
}

export const waterSortGame: GameDefinition = {
  meta: {
    id: "water-sort",
    name: "Water Sort",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Pour liquids between bottles until every bottle is one color. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "done", label: "DONE", initial: "0/3" },
      { key: "par", label: "PAR", initial: "0" },
      { key: "best", label: "BEST", initial: "Lv 0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "act", label: "Select", variant: "primary" },
        { id: "undo", label: "Undo", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new WaterSortGame(shell);
  },
};

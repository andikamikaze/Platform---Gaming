import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MarbleBlastScene } from "./scene";

class MarbleBlastGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MarbleBlastScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MarbleBlastScene(shell, {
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
    const scene = this.scene;
    this.shell.showCheats(() => {
      const cheats = scene.cheatState();
      return {
        note: "Cheats apply to this run only. Cheat scores are not saved as best scores.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("freeze", "Freeze chain", cheats.freeze, () => scene.toggleCheat("freeze")),
            cheatToggle("slow", "Slow motion", cheats.slow, () => scene.toggleCheat("slow")),
            cheatToggle("wild", "Rainbow shot", cheats.wild, () => scene.toggleCheat("wild")),
            cheatToggle("assist", "Aim assist", cheats.assist, () => scene.toggleCheat("assist")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("blast", "Blast current color", () => scene.cheat("blast")),
            cheatAction("pushback", "Push chain back", () => scene.cheat("pushback")),
            cheatAction("skip", "Skip level", () => scene.cheat("skip"), { variant: "primary" }),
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
    section("Desktop", [
      "Move the mouse to aim; click to fire a marble.",
      "Right-click to swap the current and next marble.",
      "Left/Right or A/D rotate the aim, Space fires, S swaps.",
      "K shows a hint. H help, C cheats, P pause, R restart.",
    ]),
    section("Mobile", [
      "Drag on the board to aim, then release to fire.",
      "Use the pad below the board: aim left/right, swap, fire and hint.",
    ]),
    section("Rules", [
      "Match 3 or more marbles of the same color to pop them from the chain.",
      "A rainbow shot pops a pair of any color.",
      "The chain crawls toward the drain - clear every marble to finish a level.",
      "100 handcrafted campaign levels; from 101 the spiral is generated endlessly.",
      "Finish a level under par shots for a score bonus.",
      "Progress and best score are saved under gamespace.v2.marble-blast.",
    ]),
  );
}

export const marbleBlastGame: GameDefinition = {
  meta: {
    id: "marble-blast",
    name: "Marble Blast",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Blast marbles on a spiral track and clear the chain before it drains. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "left", label: "LEFT", initial: "\u2013" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "Aim left", variant: "ghost" },
        { id: "swap", label: "Swap", variant: "ghost" },
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "right", label: "Aim right", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new MarbleBlastGame(shell);
  },
};

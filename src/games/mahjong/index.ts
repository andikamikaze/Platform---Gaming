import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MahjongScene } from "./scene";

class MahjongGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MahjongScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MahjongScene(shell, {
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
    this.shell.showCheats(() => ({
      note: "Cheat runs are not saved as personal bests or level progress.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("infinite", "Unlimited hints & shuffles", scene.infiniteEnabled, () =>
            scene.toggleInfiniteCheat(),
          ),
          cheatToggle("reveal", "Reveal matching pairs", scene.revealEnabled, () =>
            scene.toggleRevealCheat(),
          ),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("hint", "Hint a pair", () => scene.hintCheat()),
          cheatAction("shuffle", "Shuffle the board", () => scene.shuffleCheat()),
          cheatAction("sweep", "Clear the board (sweep)", () => scene.sweepCheat(), {
            variant: "primary",
          }),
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
      "Match two free tiles with the same symbol to remove them.",
      "Clear every tile to finish the level and unlock the next one.",
      "A tile is free when nothing covers it from a higher layer and its left or right side is open.",
    ]),
    section("Desktop", [
      "Click a tile, or move the cursor with the arrow keys and press Enter/Space to pick it.",
      "I hints, S shuffles, R restarts, N opens the next level after a win.",
      "H opens help, C opens cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap tiles directly, or use the pad: arrows move the cursor, Select picks a tile.",
      "The pad also has Hint and Shuffle; Help, Cheats and Pause live in the top bar.",
    ]),
    section("Rules and campaign", [
      "Each pair scores its face value: dots 1-9, then bamboo 1-9.",
      "Hints and shuffles are limited; the Cheats panel can lift that limit.",
      "If no pair is available the board reshuffles automatically, and a dead layout is repacked.",
      "Levels 1-100 are handcrafted; 101+ is a deterministic endless campaign.",
      "Best score and unlocked levels are saved on this device.",
    ]),
  );
}

export const mahjongGame: GameDefinition = {
  meta: {
    id: "mahjong",
    name: "Mahjong",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Mahjong solitaire: match free tile pairs, clear the board and chase the high score. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "tiles", label: "TILES", initial: "0" },
      { key: "pairs", label: "PAIRS", initial: "0" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "hints", label: "HINT", initial: "3" },
      { key: "shuffles", label: "SHUFFLE", initial: "2" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "act", label: "Select", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "shuffle", label: "Shuffle", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new MahjongGame(shell);
  },
};

import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { FoodMatchSwipeScene } from "./scene";

class FoodMatchSwipeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: FoodMatchSwipeScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new FoodMatchSwipeScene(shell, {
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
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("moves", "+5 moves", () => this.scene.cheatMoves()),
          cheatAction("goal", "+5 goal treats", () => this.scene.cheatGoal()),
          cheatAction("hint", "Hint", () => this.scene.hint()),
          cheatAction("shuffle", "Reshuffle", () => this.scene.cheatShuffle()),
          cheatAction("unlimited", "Unlimited moves", () => this.scene.cheatUnlimited()),
          cheatAction("win", "Instant win", () => this.scene.cheatWin()),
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
    h(
      "div",
      {},
      h("h3", { text: title }),
      h("ul", {}, items.map((item) => h("li", { text: item }))),
    );

  return h(
    "div",
    {},
    section("Rules", [
      "Swap two adjacent treats to line up 3 or more of a kind.",
      "Cleared goal treats fill your counter; cascades multiply your score.",
      "Reach the level goal before your moves run out. 100 handcrafted campaign levels, then endless 101+ generated levels.",
    ]),
    section("Controls", [
      "Mouse: drag a treat, or click two neighbours.",
      "Keyboard: arrows move the cursor, Space selects, an arrow swaps, Esc cancels.",
      "Touch: swipe, tap-tap, or use the D-pad.",
      "Shortcuts: H help · C cheats · P pause · R restart.",
    ]),
    section("Campaign", [
      "Levels 1-100 come from the original game; 101+ is a deterministic endless campaign.",
      "Progress and best score are saved under gamespace.v2.food-match-swipe.",
    ]),
  );
}

export const foodMatchSwipeGame: GameDefinition = {
  meta: {
    id: "food-match-swipe",
    name: "Food Match Swipe",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Swap adjacent treats, chain cascades and clear the goal before you run out of moves. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "goal", label: "GOAL", initial: "Cherry 0/8" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "moves", label: "MOVES", initial: "24" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "Select", variant: "primary" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell }) {
    return new FoodMatchSwipeGame(shell);
  },
};

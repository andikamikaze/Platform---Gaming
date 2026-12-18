import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { ArrowMazeScene } from "./scene";

class ArrowMazeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ArrowMazeScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ArrowMazeScene(shell, {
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
    this.shell.showCheats(() => ({
      note: "Cheats change the board only; they never unlock progress on their own.",
      sections: [
        cheatSection("toggles", "Toggles", [
          cheatToggle("freeze", "Freeze timer", scene.cheats.freeze, () => scene.toggleFreeze()),
          cheatToggle("reveal", "Reveal arrows", scene.cheats.reveal, () => scene.toggleReveal()),
          cheatToggle("safe", "Safe mode", scene.cheats.safe, () => scene.toggleSafe()),
        ]),
        cheatSection("actions", "Actions", [
          cheatAction("time", "+30 seconds", () => scene.addTime()),
          cheatAction("best", "Pull best arrow", () => scene.fireBest()),
          cheatAction("skip", "Skip board", () => scene.skipBoard()),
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
      "Pull every neon arrow out of the grid before time runs out.",
      "Each arrow is one long winding body; the triangle is its head.",
      "Tapping slides it out ALONG its own path, the body following like a snake.",
      "It only leaves when the straight lane ahead of its head is empty.",
      "A blocked tap bumps the arrow and costs one life.",
    ]),
    section("Scoring", [
      "5 points per cell of the arrow, plus a 25 point bonus for clearing a board.",
      "Long arrows are worth more, but they block more neighbours.",
    ]),
    section("Desktop", [
      "Click an arrow to pull it; hover highlights it.",
      "WASD / arrow keys move the cursor, Enter or Space fires.",
      "I hints, C opens cheats, P pauses, R restarts, H opens help.",
    ]),
    section("Mobile", [
      "Tap an arrow to pull it.",
      "The pad provides the D-pad plus FIRE and Hint buttons.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted campaign from the legacy game.",
      "Level 101+ continues with the deterministic endless generator.",
      "Progress and best score are saved in gamespace.v2.arrow-maze.",
    ]),
  );
}

export const arrowMazeGame: GameDefinition = {
  meta: {
    id: "arrow-maze",
    name: "Arrow Maze",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Pull every winding neon arrow out along its own path before time ends. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "time", label: "TIME", initial: "1:09" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "arrows", label: "ARROWS", initial: "0" },
      { key: "cheat", label: "CHEAT", initial: "OFF" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "FIRE", variant: "primary" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell }) {
    return new ArrowMazeGame(shell);
  },
};

import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TapMatchScene } from "./scene";

class TapMatchGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TapMatchScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TapMatchScene(shell, {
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
      this.shell.hideDialog("cheats");
      action();
    };
    this.shell.showCheats({
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("points", "+150 points", () => run(() => this.scene.addPointsCheat())),
          cheatAction("moves", "+3 moves", () => run(() => this.scene.addMovesCheat())),
          cheatAction("shuffle", "Shuffle the board", () => run(() => this.scene.shuffleCheat())),
          cheatAction("paint", "Reduce to 2 colors", () => run(() => this.scene.paintCheat())),
          cheatAction("skip", "Skip the bot turn", () => run(() => this.scene.skipBotCheat())),
          cheatAction("hint", "Highlight the best group", () => run(() => this.scene.hint())),
          cheatAction("win", "Instant win", () => run(() => this.scene.winCheat())),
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
      "Tap a connected group of 2+ same-color blocks (up, down, left, right) to clear it.",
      "Blocks above fall down and new blocks drop in from the top. Bigger groups score far more.",
      "You and the bot alternate turns, each with the same move budget.",
      "The first side to reach the target score wins; if every move is used, the higher score wins.",
    ]),
    section("Controls", [
      "Click or tap a block, or use the on-screen D-pad and Tap button.",
      "Arrow keys or WASD move the cursor; Enter or Space taps; K shows a hint.",
      "H help, C cheats, R restart, P pause, Esc closes dialogs.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted boards from the original game.",
      "Level 101+ is an endless generated campaign, verified with the greedy solver.",
      "Progress and best level are saved automatically under gamespace.v2.tap-match.",
    ]),
  );
}

export const tapMatchGame: GameDefinition = {
  meta: {
    id: "tap-match",
    name: "Tap Match",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Tap groups of 2+ same-color blocks to clear them and score against a bot. 100 handcrafted levels, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "turn", label: "TURN", initial: "YOU" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "moves", label: "MOVES", initial: "10" },
      { key: "bot", label: "BOT", initial: "0 · 10mv" },
      { key: "target", label: "TARGET", initial: "480" },
      { key: "best", label: "BEST", initial: "1" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "tap", label: "Tap", variant: "primary" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell }) {
    return new TapMatchGame(shell);
  },
};

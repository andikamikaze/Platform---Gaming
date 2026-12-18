import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PacManScene } from "./scene";
import { CHEAT_DESCRIPTIONS, CHEAT_KEYS, CHEAT_LABELS } from "./session";

class PacManGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PacManScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PacManScene(shell, {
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
    const descriptions = CHEAT_KEYS.map(
      (key) => `${CHEAT_LABELS[key]}: ${CHEAT_DESCRIPTIONS[key]}`,
    ).join(" ");

    this.shell.showCheats(() => ({
      note: `Practice tools. Cheat runs do not save best scores or unlock levels. ${descriptions}`,
      sections: [
        cheatSection(
          "toggles",
          "Toggles",
          CHEAT_KEYS.map((key) =>
            cheatToggle(key, CHEAT_LABELS[key], this.scene.cheatState[key], () =>
              this.scene.toggleCheat(key),
            ),
          ),
        ),
        cheatSection("actions", "Actions", [
          cheatAction("score", "+1000 score", () => this.scene.addScore()),
          cheatAction("life", "+1 life", () => this.scene.addLife()),
          cheatAction("skip", "Skip level", () => {
            this.scene.skipLevel();
            this.shell.hideDialog("cheats");
          }),
          cheatAction("disable", "Disable all", () => this.scene.disableCheats()),
        ]),
      ],
    }));
  }

  destroy(): void {}

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Eat every dot and power pellet to clear the maze and unlock the next level.",
      "You start with 3 lives (more on easy levels). A normal ghost touch costs one life.",
      "Dots are worth 10 points, power pellets 50, clearing a level 500.",
    ]),
    section("Controls", [
      "Keyboard: arrows or WASD steer, P pause, R restart, I hint, H help, C cheats.",
      "Mouse / touch: tap or drag on the board to turn toward the pointer.",
      "Mobile: the on-screen D-pad steers and the Hint button shows a route to the nearest dot.",
    ]),
    section("Ghosts", [
      "Power pellets turn the ghosts blue for a few seconds; eat them for 200 / 400 / 800 / 1600 points in a chain.",
      "Eaten ghosts return home as eyes and respawn from the house.",
      "Each ghost has its own personality: a chaser, an ambusher, a corner spinner and a shy one.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is a deterministic endless generator.",
      "Progress and best score are saved in gamespace.v2.pac-man.",
    ]),
  );
}

export const pacManGame: GameDefinition = {
  meta: {
    id: "pac-man",
    name: "PAC-MAN",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Eat every dot in the maze, dodge four ghosts and hunt them back with power pellets. 100 handcrafted mazes, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "dots", label: "DOTS", initial: "0" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "mode", label: "MODE", initial: "Solo" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "hint", label: "Hint", variant: "ghost" }],
    },
  },
  create({ shell }) {
    return new PacManGame(shell);
  },
};

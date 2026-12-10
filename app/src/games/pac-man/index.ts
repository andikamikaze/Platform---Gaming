import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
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
    const state = this.scene.cheatState;
    const toggles = CHEAT_KEYS.map((key) =>
      h(
        "button",
        {
          class: "shell-button",
          type: "button",
          "data-cheat": key,
          onclick: () => {
            this.scene.toggleCheat(key);
            this.cheats();
          },
        },
        `${CHEAT_LABELS[key]}: ${state[key] ? "ON" : "OFF"}`,
      ),
    );

    const body = h(
      "div",
      {},
      h("p", {
        text: "Practice tools. Cheat runs do not save best scores or unlock levels.",
      }),
      h("div", { class: "shell-cheats" }, toggles),
      h(
        "div",
        { class: "shell-cheats" },
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.addScore();
              this.cheats();
            },
          },
          "+1000 score",
        ),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.addLife();
              this.cheats();
            },
          },
          "+1 life",
        ),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.skipLevel();
              this.shell.hideDialog("cheats");
            },
          },
          "Skip level",
        ),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.disableCheats();
              this.cheats();
            },
          },
          "Disable all",
        ),
      ),
      h("p", {
        class: "shell-cheat-note",
        text: CHEAT_KEYS.map((key) => `${CHEAT_LABELS[key]}: ${CHEAT_DESCRIPTIONS[key]}`).join(" "),
      }),
    );

    this.shell.showDialog("cheats", { title: "Cheats", wide: true, body });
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
    name: "Pac Man",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Eat every dot in the maze, dodge four ghosts and hunt them back with power pellets. 100 handcrafted mazes, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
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

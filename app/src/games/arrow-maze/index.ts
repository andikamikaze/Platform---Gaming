import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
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
    const refresh = (): void => this.cheats();
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheats change the board only; they never unlock progress on their own.",
      }),
      actions: [
        {
          label: `Freeze timer: ${scene.cheats.freeze ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            scene.toggleFreeze();
            refresh();
          },
        },
        {
          label: `Reveal arrows: ${scene.cheats.reveal ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            scene.toggleReveal();
            refresh();
          },
        },
        {
          label: `Safe mode: ${scene.cheats.safe ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            scene.toggleSafe();
            refresh();
          },
        },
        { label: "+30 seconds", onClick: () => scene.addTime() },
        { label: "Pull best arrow", onClick: () => scene.fireBest() },
        { label: "Skip board", onClick: () => scene.skipBoard() },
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

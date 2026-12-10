import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { MazeEscapeScene } from "./scene";
import { CHEAT_KEYS, CHEAT_LABELS } from "./session";

class MazeEscapeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MazeEscapeScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MazeEscapeScene(shell, {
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

    const rows = CHEAT_KEYS.map((key) =>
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
        text: "Cheats make the run easier but disable best-score saving.",
      }),
      h("div", { class: "shell-cheats" }, rows),
      h(
        "div",
        { class: "shell-cheats" },
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.collectGemsCheat();
              this.cheats();
            },
          },
          "Collect all gems",
        ),
        h(
          "button",
          {
            class: "shell-button",
            type: "button",
            onclick: () => {
              this.scene.warpCheat();
              this.shell.hideDialog("cheats");
            },
          },
          "Warp to exit",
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
        text: `${this.scene.cheatUses} cheat ${this.scene.cheatUses === 1 ? "use" : "uses"} this run.`,
      }),
    );

    this.shell.showDialog("cheats", {
      title: "Cheats",
      wide: true,
      body,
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
    section("Desktop", [
      "WASD or arrow keys move one tile at a time.",
      "Click a explored tile to auto-walk there along the shortest route.",
      "I shows a hint, R restarts the level, N goes to the next level after a win.",
      "H opens help, C opens cheats, P pauses.",
    ]),
    section("Mobile", [
      "Tap a tile to walk to it; swipe to run until you hit a wall.",
      "The on-screen pad has a D-pad and a Hint button.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Rules", [
      "Find the golden key, then reach the exit door to clear the level.",
      "Each gem is worth 50 points; clearing a level grants time and life bonuses.",
      "You have 3 lives and a per-level timer - ghosts and the clock can end the run.",
      "Getting caught costs a life and grants a short invulnerability window.",
      "Using cheats disables best-score saving for the run.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted mazes from the legacy game.",
      "Level 101+ continues with the deterministic endless generator.",
      "Progress and best score are saved in gamespace.v2.maze-escape.",
    ]),
  );
}

export const mazeEscapeGame: GameDefinition = {
  meta: {
    id: "maze-escape",
    name: "Maze Escape",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Race through handcrafted mazes, grab the key and gems, and escape before the ghosts catch you. 100 levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "time", label: "TIME", initial: "1:00" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "gems", label: "GEMS", initial: "0/0" },
      { key: "key", label: "KEY", initial: "NO" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "hint", label: "Hint", variant: "ghost" }],
    },
  },
  create({ shell }) {
    return new MazeEscapeGame(shell);
  },
};

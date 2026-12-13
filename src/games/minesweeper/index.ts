import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { MinesweeperScene } from "./scene";

class MinesweeperGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MinesweeperScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MinesweeperScene(shell, {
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
    const refresh = (): void => this.cheats();
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheat runs still unlock the next level but are not saved as best times.",
      }),
      actions: [
        {
          label: `Show mines: ${this.scene.xrayOn ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            this.scene.toggleXray();
            refresh();
          },
        },
        {
          label: `Freeze timer: ${this.scene.freezeOn ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            this.scene.toggleFreeze();
            refresh();
          },
        },
        {
          label: "Flag every mine",
          onClick: () => this.scene.flagAll(),
        },
        {
          label: "Reveal every safe cell",
          onClick: () => this.scene.revealAll(),
        },
        { label: "Previous level", onClick: () => this.scene.prevLevel() },
        { label: "Next level", onClick: () => this.scene.nextLevel() },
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
    section("Desktop", [
      "Left click reveals a cell; right click plants or removes a flag.",
      "Arrow keys move the cursor, Space or Enter reveals, F flags the cursor cell.",
      "I hints a safe cell, R restarts, N/B jump to the next/previous level.",
      "H opens help, C opens cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a cell to reveal it; tap Flag first to switch taps to flag mode.",
      "The pad provides the D-pad plus Open, Flag and Hint buttons.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Rules", [
      "A number shows how many of the 8 neighbours are mines.",
      "An empty cell opens its whole safe neighbourhood automatically.",
      "Your first reveal is always safe, with a mine-free 3x3 zone.",
      "Flags are guesses; wrong flags are crossed out in red when you lose.",
      "Reveal all safe cells to win the board.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted campaign, with rising board sizes and mine counts.",
      "Level 101+ continues with endless generated boards.",
      "Progress and best times are saved automatically in gamespace.v2.minesweeper.",
    ]),
    section("Cheats", [
      "Show mines, freeze the timer, flag every mine, or reveal every safe cell.",
      "Cheated clears unlock the next level but never record a best time.",
    ]),
  );
}

export const minesweeperGame: GameDefinition = {
  meta: {
    id: "minesweeper",
    name: "Minesweeper",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Reveal every safe cell, flag the mines, never click the wrong one. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "board", label: "BOARD", initial: "9x9" },
      { key: "mines", label: "MINES", initial: "10" },
      { key: "cleared", label: "CLEARED", initial: "0" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "READY" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "open", label: "Open", variant: "primary" },
        { id: "flag", label: "Flag" },
        { id: "hint", label: "Hint" },
      ],
    },
  },
  create({ shell }) {
    return new MinesweeperGame(shell);
  },
};

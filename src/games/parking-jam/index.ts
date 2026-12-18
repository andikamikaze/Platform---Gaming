import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { ParkingJamScene } from "./scene";

class ParkingJamGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ParkingJamScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ParkingJamScene(shell, {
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
    // Legacy dialog actions closed the menu before running, so keep that order.
    const run = (action: () => void): (() => void) => () => {
      this.shell.hideDialog("cheats");
      action();
    };
    this.shell.showCheats({
      note: "Assisted runs still unlock the next level but never record a best score.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("hint", "Hint: show the next slide", run(() => this.scene.hintCheat())),
          cheatAction("auto", "Auto-slide one move", run(() => this.scene.autoCheat())),
          cheatAction("tow", "Tow the selected car", run(() => this.scene.towCheat())),
          cheatAction("escape", "Instant escape", run(() => this.scene.escapeCheat())),
          cheatAction("undo", "Undo last slide", run(() => this.scene.undoCheat())),
          cheatAction("prev", "Previous level", run(() => this.scene.prevLevel())),
          cheatAction("next", "Next level", run(() => this.scene.skipLevel())),
        ]),
      ],
    });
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
      "Slide the blocking cars aside and drive the gold car out through the exit gap on the right.",
      "Every slide, however many cells, counts as one move. Beat the par for the level.",
    ]),
    section("Desktop", [
      "Click a car, then click a glowing slot - or drag the car along its lane.",
      "Tab or 1-9 picks a car, arrow keys/WASD slide it, Enter drives for the exit.",
      "G hints, U undoes, R restarts, N opens the next level after a win, B toggles the pad.",
      "H opens help, C opens cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap or drag cars directly.",
      "The pad slides the selected car, cycles cars, drives for the exit and undoes.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted campaign from the original game.",
      "Level 101+ is an endless generated run, always checked solvable before it is served.",
      "Progress and best (fewest moves) are saved automatically in gamespace.v2.parking-jam.",
    ]),
    section("Cheats", [
      "Hint, auto-slide, tow a blocking car, instant escape and undo live in Cheats.",
      "Assisted runs are marked and do not record a best score.",
    ]),
  );
}

export const parkingJamGame: GameDefinition = {
  meta: {
    id: "parking-jam",
    name: "Parking Jam",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Slide blocking cars aside and drive the gold car out. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "par", label: "PAR", initial: "-" },
      { key: "best", label: "BEST", initial: "-" },
      { key: "cleared", label: "CLEARED", initial: "0/100" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "exit", label: "Exit lane", variant: "primary" },
        { id: "cycle", label: "Next car" },
        { id: "undo", label: "Undo", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new ParkingJamGame(shell);
  },
};

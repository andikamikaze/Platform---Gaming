import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { NonogramScene } from "./scene";

class NonogramGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: NonogramScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new NonogramScene(shell, {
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
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Assists flag the run: it still unlocks the next level, but the best score is not saved.",
      }),
      actions: [
        { label: "Hint: reveal one cell", onClick: () => this.scene.hint() },
        { label: "Complete one row", onClick: () => this.scene.completeRowCheat() },
        { label: "Solve the picture", variant: "primary", onClick: () => this.scene.solveCheat() },
        { label: "Clear mistakes", onClick: () => this.scene.clearMistakesCheat() },
        { label: "Reset the clock", onClick: () => this.scene.resetTimeCheat() },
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
      "Each clue is the length of an unbroken run of filled cells in that row or column, in order.",
      "Fill cells until every row and column matches its clues and the hidden picture appears.",
      "A clue dims when that line already matches it exactly.",
    ]),
    section("Desktop", [
      "Click a cell to fill it; right-click to mark it empty (X).",
      "Arrow keys move the cursor; Space or Enter acts on it.",
      "X toggles X mode, R restarts, N opens the next level after a win.",
      "H opens help, C opens cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a cell to fill it. The pad X button marks the selected cell empty.",
      "The pad arrows move the cursor; Fill, X and Hint sit next to them.",
    ]),
    section("Rules", [
      "Five wrong fills end the run; the hidden picture is then shown faintly.",
      "There is no penalty for a wrong X mark, and marks can always be cleared.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted pictures; 101+ is the endless generated campaign.",
      "Progress and best scores are saved automatically in gamespace.v2.nonogram.",
    ]),
  );
}

export const nonogramGame: GameDefinition = {
  meta: {
    id: "nonogram",
    name: "Nonogram",
    category: "puzzle",
    catLabel: "Puzzle",
    description: "Fill cells from the number clues to reveal the hidden picture. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "size", label: "SIZE", initial: "5×5" },
      { key: "filled", label: "FILLED", initial: "0/25" },
      { key: "mistakes", label: "MISTAKES", initial: "0/5" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "best", label: "BEST", initial: "—" },
      { key: "status", label: "STATUS", initial: "PLAYING" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fill", label: "Fill", variant: "primary" },
        { id: "mark", label: "X", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new NonogramGame(shell);
  },
};

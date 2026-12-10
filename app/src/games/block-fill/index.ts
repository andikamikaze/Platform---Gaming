import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { BlockFillScene } from "./scene";

class BlockFillGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BlockFillScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BlockFillScene(shell, {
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
        text: "Auto-finish flags the run: the level unlocks but no best score is saved.",
      }),
      actions: [
        {
          label: `Show solution: ${this.scene.ghostOn ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            this.scene.toggleGhostCheat();
            refresh();
          },
        },
        { label: "Hint next cell", onClick: () => this.scene.hintCheat() },
        { label: "Auto-finish level", onClick: () => this.scene.solveCheat() },
        { label: "Clear my path", onClick: () => this.scene.clearCheat() },
        { label: "Skip level", onClick: () => this.scene.skipCheat() },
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
      "Fill every unblocked cell with one continuous stroke.",
      "Start on the green S and finish on the red E.",
      "Step only onto orthogonal neighbours; E opens as the last cell.",
    ]),
    section("Desktop", [
      "Click or drag cells to draw the path; dragging fast still fills skipped cells in a straight line.",
      "Click an earlier cell of your path to rewind to it.",
      "Arrow keys extend from the path head, Backspace/Delete undo one step.",
      "R restarts, N opens the next level after a win, H help, C cheats, P pause.",
    ]),
    section("Mobile", [
      "Drag on the board, or use the D-pad below it.",
      "Undo steps back one cell; Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign.",
      "Level 101+ continues with deterministic endless boards.",
      "Progress and best scores are saved automatically.",
    ]),
    section("Cheats", [
      "Show the full solution, hint the next cell, auto-finish, clear the path or skip a level.",
      "Auto-finished runs never record a best score.",
    ]),
  );
}

export const blockFillGame: GameDefinition = {
  meta: {
    id: "block-fill",
    name: "Block Fill",
    category: "puzzle",
    catLabel: "Puzzle",
    description: "Fill every cell with one stroke from start to finish. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "filled", label: "FILLED", initial: "0/15" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "PLAYING" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "undo", label: "Undo", variant: "ghost" }],
    },
  },
  create({ shell }) {
    return new BlockFillGame(shell);
  },
};

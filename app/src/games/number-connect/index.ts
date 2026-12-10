import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { NumberConnectScene } from "./scene";

class NumberConnectGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: NumberConnectScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new NumberConnectScene(shell, {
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
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Cheats act on the cursor cell: use the arrows or tap a tile first.",
      }),
      actions: [
        { label: "Show hint", onClick: () => this.scene.hintCheat() },
        { label: "Play best move", onClick: () => this.scene.bestMoveCheat() },
        { label: "Double tile", onClick: () => this.scene.doubleCheat() },
        { label: "+500 score", onClick: () => this.scene.scoreCheat() },
        { label: "Place target", onClick: () => this.scene.targetCheat() },
        { label: "New board", onClick: () => this.scene.reshuffleCheat() },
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
    section("How to play", [
      "Chain two or more equal tiles. Steps are orthogonal only - no diagonals.",
      "On confirm, only the last tile is multiplied by 2, exactly once - a longer chain never multiplies more.",
      "Connected tiles are not deleted and no new tiles drop in. You score the new value.",
      "Reach the target to win the round. If no adjacent equal pair remains, the round ends.",
      "Use Undo to step back in the current chain, or Clear to remove it.",
    ]),
    section("Desktop", [
      "Arrows or WASD move the cursor, Space picks, Enter merges.",
      "Backspace undoes the chain, R restarts, N opens the next level after a round.",
      "H opens help, C opens cheats, P pauses, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap or drag across equal neighbours to build a chain; release to merge.",
      "The pad has arrows plus Pick, Merge, Undo and Clear.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted boards.",
      "Level 101+ is a deterministic endless campaign.",
      "Progress and best score are saved on this device.",
    ]),
  );
}

export const numberConnectGame: GameDefinition = {
  meta: {
    id: "number-connect",
    name: "Number Connect",
    category: "puzzle",
    catLabel: "Puzzle",
    description:
      "Chain equal neighbours and double the last tile. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "target", label: "TARGET", initial: "64" },
      { key: "round", label: "ROUND", initial: "1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "pick", label: "Pick" },
        { id: "merge", label: "Merge", variant: "primary" },
        { id: "undo", label: "Undo", variant: "ghost" },
        { id: "clear", label: "Clear", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new NumberConnectGame(shell);
  },
};

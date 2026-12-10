import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { BlockPaintScene } from "./scene";

class BlockPaintGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BlockPaintScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BlockPaintScene(shell, {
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
        text: "Cheat paints still unlock the next level but never save a best score.",
      }),
      actions: [
        {
          label: `Solution route: ${this.scene.routeVisible ? "On" : "Off"}`,
          close: false,
          onClick: () => {
            this.scene.toggleRouteCheat();
            refresh();
          },
        },
        { label: "Hint next move", onClick: () => this.scene.hintCheat() },
        { label: "Play best move", onClick: () => this.scene.bestMoveCheat() },
        { label: "Paint +5", onClick: () => this.scene.paintCheat() },
        { label: "Paint all", onClick: () => this.scene.paintAllCheat() },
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
      "Slide your puck until it hits a wall or the edge; every cell you cross is painted.",
      "Paint every open cell to clear the level. Each level is verified solvable.",
    ]),
    section("Desktop", [
      "Arrows or W A S D slide in a direction.",
      "Click any cell to slide toward it.",
      "H help \u00b7 C cheats \u00b7 P pause \u00b7 R restart \u00b7 N next level.",
    ]),
    section("Mobile", [
      "Use the direction pad below the board, or swipe across the board.",
      "Tap a cell to slide toward it. Hint is on the pad.",
    ]),
    section("Rules", [
      "Every slide counts as one move, even if it paints nothing new.",
      "If no unpainted cell can be reached, the level ends as unsolved.",
      "Cheats \u2192 Solution route reveals the full route from your current position.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy campaign.",
      "Level 101+ continues with deterministic endless boards.",
      "Progress and best scores are saved automatically.",
    ]),
  );
}

export const blockPaintGame: GameDefinition = {
  meta: {
    id: "block-paint",
    name: "Block Paint",
    category: "puzzle",
    catLabel: "Puzzle",
    description: "Slide your puck and paint every cell to clear the level. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "painted", label: "PAINTED", initial: "0/0" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "PAINT" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "hint", label: "Hint", variant: "ghost" }],
    },
  },
  create({ shell }) {
    return new BlockPaintGame(shell);
  },
};

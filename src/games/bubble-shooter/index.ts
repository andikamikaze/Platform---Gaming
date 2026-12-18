import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { BubbleShooterScene } from "./scene";

class BubbleShooterGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BubbleShooterScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BubbleShooterScene(shell, {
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
    this.shell.showCheats(() => {
      const state = this.scene.cheatState();
      return {
        note: "Cheat runs are not saved as personal bests or campaign progress.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("wild", "Wild bubble", state.wild, () => this.scene.toggleCheat("wild")),
            cheatToggle("freeze", "Freeze ceiling", state.freeze, () => this.scene.toggleCheat("freeze")),
            cheatToggle("trace", "Full trajectory", state.trace, () => this.scene.toggleCheat("trace")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("score", "+250 score", () => {
              this.shell.hideDialog("cheats");
              this.scene.cheatScore();
            }),
            cheatAction(
              "row",
              "Clear bottom row",
              () => {
                this.shell.hideDialog("cheats");
                this.scene.cheatClearRow();
              },
              { variant: "primary" },
            ),
          ]),
        ],
      };
    });
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "Match 3 or more bubbles of the same color to pop them.",
      "Disconnected bubbles drop for bonus points.",
      "Clear the board (or reach the score target on some levels) before you run out of moves.",
      "A new row is added periodically; the HUD shows when the next row arrives.",
      "Cross the dashed danger line or run out of moves and you lose.",
    ]),
    section("Desktop", [
      "Move the mouse over the board to aim, click to fire.",
      "Arrow keys fine-tune the aim; Space or Enter fires.",
      "K shows a hint. H help, C cheats, P pause, R restart.",
    ]),
    section("Mobile", [
      "Drag on the board to aim and release to fire, or use the Aim left / Fire / Aim right pad.",
      "Hint suggests the best angle for the loaded bubble.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted campaign; 101+ continues as endless generated layouts.",
      "Progress and best score are saved in gamespace.v2.bubble-shooter.",
    ]),
  );
}

export const bubbleShooterGame: GameDefinition = {
  meta: {
    id: "bubble-shooter",
    name: "Bubble Shooter",
    category: "casual",
    catLabel: "Casual",
    description:
      "Match colors, clear the board, and beat your best score in a solo bubble shooter. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "left", label: "LEFT", initial: "—" },
      { key: "target", label: "TARGET", initial: "Clear board" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "Aim left", variant: "ghost" },
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "right", label: "Aim right", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new BubbleShooterGame(shell);
  },
};

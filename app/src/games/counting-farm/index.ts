import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CountingFarmScene } from "./scene";

class CountingFarmGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CountingFarmScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CountingFarmScene(shell, {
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
        text: "Cheats are free in this solo counting game - they never block progress.",
      }),
      actions: [
        {
          label: `Reveal answer: ${this.scene.isRevealOn() ? "ON" : "OFF"}`,
          close: false,
          onClick: () => {
            this.scene.toggleRevealCheat();
            this.cheats();
          },
        },
        { label: "50:50 (hide one wrong)", onClick: () => this.scene.fiftyCheat() },
        { label: "+1 star", onClick: () => this.scene.addStarCheat() },
        { label: "Skip round", onClick: () => this.scene.skipCheat() },
        { label: "Hint", onClick: () => this.scene.hint() },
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
      "Count the animals, then click the right number or press 1-3.",
      "Arrow keys move the selection; Space or Enter picks it.",
      "H help, C cheats, P pause, R restart, Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap an answer, or use the pad: arrows move, Pick answers, Hint helps.",
      "Help, Cheats and Pause live in the top bar.",
    ]),
    section("Rules", [
      "Each round asks either for every animal or for one kind - read the question.",
      "A correct answer earns one star. Timed rounds start at level 36.",
      "There is no game over: a wrong answer or a timeout shows the answer and moves on.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted legacy rounds.",
      "Level 101+ continues with the deterministic endless generator.",
      "Progress, stars and best times are saved in gamespace.v2.counting-farm.",
    ]),
    section("Cheats", ["Reveal the answer, 50:50, add a star, skip the round, or ask for a hint."]),
  );
}

export const countingFarmGame: GameDefinition = {
  meta: {
    id: "counting-farm",
    name: "Counting Farm",
    category: "kids",
    catLabel: "Kids",
    description:
      "Count the farm animals and pick the right number. 100 handcrafted rounds, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "stars", label: "STARS", initial: "0" },
      { key: "time", label: "TIME", initial: "\u2014" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "Pick", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new CountingFarmGame(shell);
  },
};

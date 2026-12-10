import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { RpsScene } from "./scene";

class RockPaperScissorsGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: RpsScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new RpsScene(shell, {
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
    const scene = this.scene;
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Practice tools. Cheat wins still unlock the next level, like the legacy game.",
      }),
      actions: [
        {
          label: `Rig the machine to lose: ${scene.rigEnabled ? "ON" : "OFF"}`,
          close: false,
          onClick: () => {
            scene.toggleCheat("rig");
            this.cheats();
          },
        },
        {
          label: `Reveal the machine's throw: ${scene.revealEnabled ? "ON" : "OFF"}`,
          close: false,
          onClick: () => {
            scene.toggleCheat("reveal");
            this.cheats();
          },
        },
        {
          label: `Skip the countdown: ${scene.fastEnabled ? "ON" : "OFF"}`,
          close: false,
          onClick: () => {
            scene.toggleCheat("fast");
            this.cheats();
          },
        },
        { label: "Show a hint", onClick: () => scene.hint() },
        { label: "Win the level instantly", onClick: () => scene.winCheat() },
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
    section("Rules", [
      "Pick rock, paper or scissors after the three-count. Rock beats scissors, scissors beat paper, paper beats rock.",
      "Win a round to score a point; ties replay the round. First to the level target wins the duel.",
    ]),
    section("Desktop", [
      "Keys 1, 2, 3 throw rock, paper, scissors.",
      "K hints, H help, C cheats, P pause, R restart, N next level after a win, Space/Enter continues.",
    ]),
    section("Mobile", [
      "Tap one of the three throw buttons in the arena.",
      "The pad has Rock, Paper, Scissors and Hint; Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted scenarios from the original game, each with a curated machine pattern and target.",
      "Level 101+ uses the legacy endless generator with escalating patterns.",
      "Win a level to unlock the next one. Progress and best level are saved in this browser (gamespace.v2.rock-paper-scissors).",
    ]),
  );
}

export const rockPaperScissorsGame: GameDefinition = {
  meta: {
    id: "rock-paper-scissors",
    name: "Rock Paper Scissors",
    category: "trivia",
    catLabel: "Trivia",
    description:
      "Duel the machine at rock, paper, scissors. 100 handcrafted AI scenarios, then endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "round", label: "ROUND", initial: "1" },
      { key: "you", label: "YOU", initial: "0" },
      { key: "foe", label: "MACHINE", initial: "0" },
      { key: "target", label: "TARGET", initial: "3" },
      { key: "best", label: "BEST", initial: "\u2014" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "rock", label: "Rock" },
        { id: "paper", label: "Paper" },
        { id: "scissors", label: "Scissors" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new RockPaperScissorsGame(shell);
  },
};

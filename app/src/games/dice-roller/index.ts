import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { DiceRollerScene } from "./scene";

class DiceRollerGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: DiceRollerScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new DiceRollerScene(shell, {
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
        text: "Solo practice tools. Assisted rounds do not advance the campaign or record a best score.",
      }),
      actions: [
        { label: "+25 points", onClick: () => scene.cheat("points") },
        { label: "+3 rolls", onClick: () => scene.cheat("rolls") },
        { label: "Lucky roll", onClick: () => scene.cheat("lucky") },
        { label: "Skip bot", onClick: () => scene.cheat("skip") },
        { label: "Hint: best dice count", onClick: () => scene.showHint() },
        { label: "Previous level", onClick: () => scene.prevLevel() },
        { label: "Next level", onClick: () => scene.nextLevel() },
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
      "Roll 1-6 dice on your turn; each die adds its pips to your score.",
      "Bonuses: N of a kind = 50 x N, straight 1-N = 40, three pairs = 30.",
      "Reach the target before the bot, or finish ahead when both roll limits run out.",
      "A seeded coin flip decides who starts, then turns alternate.",
      "Levels 1-100 are the handcrafted legacy table scenarios; 101+ is endless.",
    ]),
    section("Desktop", [
      "1-6 choose how many dice to roll.",
      "Space or Enter rolls \u00b7 R restarts \u00b7 N opens the next level after a win.",
      "H help \u00b7 C cheats \u00b7 I hint \u00b7 P or Esc pauses.",
    ]),
    section("Mobile", [
      "Tap a dice count, then tap Roll.",
      "The pad: left/right changes the count, Roll rolls, Hint marks the best count.",
      "Help, Cheats, Pause and Restart live in the top bar.",
    ]),
    section("Campaign", [
      "Clear a level to unlock the next one; progress and best scores are saved automatically.",
      "Cheats only work in the solo campaign; assisted rounds do not advance it.",
      "Progress is stored in gamespace.v2.dice-roller.",
    ]),
  );
}

export const diceRollerGame: GameDefinition = {
  meta: {
    id: "dice-roller",
    name: "Dice Roller",
    category: "casino",
    catLabel: "Casino",
    description:
      "Dice duel campaign: 100 handcrafted table scenarios, then endless generated scenarios from level 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "you", label: "YOU", initial: "0/60" },
      { key: "bot", label: "BOT", initial: "0/60" },
      { key: "left", label: "LEFT", initial: "14" },
      { key: "best", label: "BEST", initial: "\u2014" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "roll", label: "Roll", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new DiceRollerGame(shell);
  },
};

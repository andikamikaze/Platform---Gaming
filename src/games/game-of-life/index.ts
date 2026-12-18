import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatNumber, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { LifeScene } from "./scene";

class LifeGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: LifeScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new LifeScene(shell, {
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

  menu() {
    const setup = (kind: "vsBot" | "pass", seats: number) => () => {
      this.scene.setupGame(kind, seats);
    };
    return {
      eyebrow: "Board",
      title: "The Game of Life",
      tagline: "Spin the wheel, pick a career or go to college, build a family and a fortune, and retire with the most money!",
      badges: ["VS Bot", "Pass & Play"],
      actions: [
        { id: "vsbot2", label: "VS Bot", hint: "You vs 1 bot", primary: true, onSelect: setup("vsBot", 2) },
        { id: "vsbot4", label: "VS Bot - 4 seats", hint: "You vs 3 bots", onSelect: setup("vsBot", 4) },
        { id: "pass2", label: "Pass & Play - 2 players", hint: "Share this device", onSelect: setup("pass", 2) },
        { id: "pass4", label: "Pass & Play - 4 players", hint: "Share this device", onSelect: setup("pass", 4) },
        { id: "help", label: "How to play", keepOpen: true, onSelect: () => this.help() },
      ],
    };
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
    this.shell.showCheats(() => ({
      note: "Offline only. Assisted runs are just for practice.",
      sections: [
        cheatSection("spinner", "Spinner", [
          cheatNumber("next-spin", "Next spin (0 = fair roll)", scene.session.cheats.nextSpin ?? 0, (value) => {
            scene.session.cheats.nextSpin = value >= 1 && value <= 10 ? value : null;
          }, { min: 0, max: 10, suffix: "0 = off" }),
          cheatToggle("no-loans", "No loans (bank covers payments)", scene.session.cheats.noLoans, () => {
            scene.session.cheats.noLoans = !scene.session.cheats.noLoans;
            scene.session.cheated = true;
          }),
        ]),
        cheatSection("finish", "Finish", [
          cheatAction("finish", "Retire current player now", () => {
            this.shell.hideDialog("cheats");
            scene.session.instantFinish();
          }),
        ]),
      ],
    }));
  }

  destroy(): void {
    /* Scene timers are owned by the Phaser scene lifecycle. */
  }
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Goal", [
      "Travel from Start to Retire! building a career, home and family - and retire with the most money.",
    ]),
    section("Your turn", [
      "First, choose the Career Path (work right away) or the College Path (pay $100K tuition, unlock bigger salaries).",
      "Spin 1-10 and drive forward. Passing a red stop sign means you must stop and decide (Get Married?, Grow Your Family?, Retire Early?).",
      "Payday banks your salary. If anyone spins your career bonus number, you collect bonus salary too.",
    ]),
    section("Spaces and cards", [
      "Career: draw 2 job cards, keep 1. House: buy a home for its price, sell it at retirement. Invest: payouts whenever anyone spins your number.",
      "If you cannot pay, the bank lends you money in $20K chunks - settled with interest at retirement.",
    ]),
    section("Scoring", [
      "Final score = cash - loans with interest + house sale values + family and pet bonuses + retirement-order bonus.",
      "Ties break by most family members, then earliest retirement.",
    ]),
    section("Controls", [
      "Tap SPIN (or Space) to spin; decision buttons appear in the panel. Y/N answers stop signs. H help, C cheats, I hint, R restart.",
    ]),
  );
}

export const gameOfLifeGame: GameDefinition = {
  meta: {
    id: "game-of-life",
    name: "The Game of Life",
    category: "board",
    catLabel: "Board",
    pixelArt: true,
    description:
      "Spin a 1-10 wheel along the winding life path: career or college, marriage, houses, investments and surprise events. Richest retiree wins.",
    modes: ["soloBot", "local"],
    layouts: ["single"],
    maxPlayers: 4,
    hiddenInfo: false,
    hud: [
      { key: "turn", label: "TURN", initial: "You" },
      { key: "money", label: "MONEY", initial: "$200K" },
      { key: "salary", label: "SALARY", initial: "-" },
      { key: "family", label: "FAMILY", initial: "0" },
      { key: "loans", label: "LOANS", initial: "$0K" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "spin", label: "Spin", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new LifeGame(shell);
  },
};

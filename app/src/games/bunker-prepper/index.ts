import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { BunkerPrepperScene } from "./scene";

class BunkerPrepperGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BunkerPrepperScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BunkerPrepperScene(shell, {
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
        text: "Cheat runs are marked assisted and do not save campaign progress or the best score.",
      }),
      actions: [
        { label: "+12 all resources", onClick: () => scene.cheat("res") },
        { label: "Full stats", onClick: () => scene.cheat("stats") },
        { label: "Auto-dig bunker", onClick: () => scene.cheat("dig") },
        { label: "Build everything", onClick: () => scene.cheat("build") },
        { label: "Fill stockpile", onClick: () => scene.cheat("stock") },
        { label: "+2 days deadline", onClick: () => scene.cheat("time") },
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
      "Race the rival to 100% readiness before the inspectors arrive.",
      "Readiness counts ten checks: dig target, five facilities and four stock targets.",
      "Keep hunger, energy and health in check - a collapse loses the race.",
    ]),
    section("Desktop", [
      "Click a yard tile to gather, soil to dig, or a dug room to build.",
      "Arrow keys or WASD move up to 5 tiles per turn.",
      "E eat - B rest - T scout - I hint - 1-5 pick a building.",
      "H help - C cheats - P pause - R restart - N new map.",
    ]),
    section("Mobile", [
      "Tap cells to act; the pad has movement, Eat, Rest, Scout and Hint.",
      "Pick a building from the palette, then tap an empty dug room.",
      "Tap Hint to mark the suggested next cell.",
    ]),
    section("Rules", [
      "Each action costs 60 minutes; resting costs 6 hours.",
      "Raiders, cave-ins and storms hit at 06:00 following the scenario script.",
      "Facilities: storage raises capacity, bed restores more energy, generator protects night work, farm grows food and radio completes the set - each one counts toward readiness.",
      "Campaign: 100 handcrafted scenarios, then endless scenarios from 101+.",
    ]),
    section("Modes & cheats", [
      "Single player races the bot. Hotseat mode lets two players share the device.",
      "Cheats, pause and new map are offline only; a fair win saves progress and the best spare time.",
    ]),
  );
}

export const bunkerPrepperGame: GameDefinition = {
  meta: {
    id: "bunker-prepper",
    name: "Bunker Prepper",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Race a rival to dig, build and stock a secret bunker before the inspectors arrive. 100 handcrafted scenarios, endless 101+.",
    modes: ["soloBot", "local"],
    layouts: ["single", "hotseat"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "day", label: "DAY", initial: "D1 06:00" },
      { key: "left", label: "LEFT", initial: "9d 0h" },
      { key: "ready", label: "READY", initial: "0% · 0%" },
      { key: "dug", label: "DUG", initial: "0/6" },
      { key: "first", label: "FIRST", initial: "?" },
      { key: "best", label: "BEST", initial: "—" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "eat", label: "Eat" },
        { id: "rest", label: "Rest" },
        { id: "scout", label: "Scout" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new BunkerPrepperGame(shell);
  },
};

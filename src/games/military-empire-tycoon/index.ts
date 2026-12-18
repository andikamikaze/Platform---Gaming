import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MilitaryEmpireScene } from "./scene";

class MilitaryEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MilitaryEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MilitaryEmpireScene(shell, {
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
    const scene = this.scene;
    this.shell.showCheats({
      note: "Using any cheat marks this level: progress and best scores are not saved.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("freeze", "Freeze time (toggle)", () => scene.cheat("freeze")),
          cheatAction("money", "+$500", () => scene.cheat("money")),
          cheatAction("time", "+30 seconds", () => scene.cheat("time")),
          cheatAction("win", "Win instantly", () => scene.cheat("win"), { variant: "primary" }),
        ]),
      ],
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
      "Reach the level's money target before the clock runs out and before the rival reaches it.",
      "The rival climbs steadily toward the same target - build aggressively when it gets close.",
      "Winning unlocks the next level and saves your best haul.",
    ]),
    section("Base economy", [
      "Mine: produces steel. Refinery: produces fuel (building it costs steel).",
      "Barracks: produces troops. Training Camp: adds passive money (building it costs steel + fuel).",
      "HQ: multiplies every production line and the tax bonus. Expensive, but powerful.",
      "Collect Tax: instant money equal to 100 x HQ level x the level's tax modifier.",
    ]),
    section("Desktop", [
      "1 mine · 2 refinery · 3 barracks · 4 training camp · 5 HQ - a number builds or upgrades that building.",
      "T collects tax · arrow keys move focus · Enter builds or collects the focused item.",
      "R restarts · H help · C cheats · P pause · Esc closes dialogs.",
    ]),
    section("Mobile", [
      "Tap a building card to build it, or use the pad: the d-pad moves focus, Build activates the focused card, Tax collects tax.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted scenarios from the original game.",
      "Level 101+ is the endless generated campaign.",
      "Progress is stored under gamespace.v2.military-empire-tycoon.",
    ]),
  );
}

export const militaryEmpireTycoonGame: GameDefinition = {
  meta: {
    id: "military-empire-tycoon",
    name: "Military Empire",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Build and manage a military base: mines, refineries, barracks, training camps and HQ upgrades. Reach the money target before the rival. 100 handcrafted campaigns, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "money", label: "MONEY", initial: "$900" },
      { key: "target", label: "TARGET", initial: "$2,670" },
      { key: "time", label: "TIME", initial: "1:00" },
      { key: "rival", label: "RIVAL", initial: "$900" },
      { key: "steel", label: "STEEL", initial: "0" },
      { key: "fuel", label: "FUEL", initial: "0" },
      { key: "manpower", label: "TROOPS", initial: "10" },
      { key: "score", label: "SCORE", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "Build", variant: "primary" },
        { id: "tax", label: "Tax" },
      ],
    },
  },
  create({ shell }) {
    return new MilitaryEmpireGame(shell);
  },
};

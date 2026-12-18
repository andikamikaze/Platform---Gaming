import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TruckEmpireScene } from "./scene";

class TruckEmpireTycoonGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TruckEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TruckEmpireScene(shell, {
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
      note: "Using any cheat marks this level: progress and best money are not saved.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("money", "+$1.000", () => scene.cheat("money")),
          cheatAction("truck", "+1 truck", () => scene.cheat("truck")),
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
      "Grow the trucking company and reach the money target before the day limit runs out.",
      "100 handcrafted levels, then endless generated levels from 101+.",
      "Each level's target was validated against the reference fleet simulation.",
    ]),
    section("Controls", [
      "Click a route line to assign an idle truck to it.",
      "Click an idle truck in the DEPOT panel (top right) to upgrade it.",
      "Beli Truk buys a new level-1 truck; Hari Berikutnya processes deliveries and starts the next day.",
      "B buy · Space/Enter next day · 1-5 assign route · R restart · N next level · H help · C cheats · P pause.",
      "On touch screens use the pad buttons: Beli Truk and Hari Berikutnya.",
    ]),
    section("Routes & trucks", [
      "Every route has a payout and a duration. Higher truck levels finish routes faster (level 2 = 1.25x, level 3 = 1.5x, ...).",
      "Some routes require a level-2+ truck. Route payouts change per level with the market modifiers.",
      "Short routes pay back fast; long routes need a stronger truck so they do not stall.",
      "Idle trucks wait in the DEPOT panel; a truck on a route is stamped on the map until its delivery finishes.",
    ]),
    section("Tips", [
      "Only buy a truck when enough days remain to earn the price back.",
      "Upgrades pay off when a specific route pays much more.",
      "Progress is saved automatically when you win without cheats; you resume from the highest unlocked level.",
    ]),
  );
}

export const truckEmpireTycoonGame: GameDefinition = {
  meta: {
    id: "truck-empire-tycoon",
    name: "Truck Empire Tycoon",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Run a trucking empire: buy and upgrade trucks, assign routes and hit the money target before the day limit. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "day", label: "DAY", initial: "1/6" },
      { key: "money", label: "MONEY", initial: "$1.000" },
      { key: "target", label: "TARGET", initial: "$2.900" },
      { key: "fleet", label: "FLEET", initial: "1" },
      { key: "daysleft", label: "DAYS LEFT", initial: "5" },
      { key: "best", label: "BEST", initial: "$0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "buy_truck", label: "Beli Truk" },
        { id: "next_day", label: "Hari Berikutnya", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new TruckEmpireTycoonGame(shell);
  },
};

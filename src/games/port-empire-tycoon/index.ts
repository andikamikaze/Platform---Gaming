import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PortEmpireScene } from "./scene";

class PortEmpireTycoonGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PortEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PortEmpireScene(shell, {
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
          cheatAction("money", "+$1,000", () => scene.cheat("money")),
          cheatAction("reputation", "Max reputation", () => scene.cheat("reputation")),
          cheatAction("win", "Win now", () => scene.cheat("win"), { variant: "primary" }),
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
      "Campaign: reach the money target before the day limit - and before the rival port bot.",
      "100 handcrafted levels, then endless generated levels from 101+.",
    ]),
    section("Mechanics", [
      "Ships arrive daily and wait in the queue. Press Next Day to process them.",
      "Docked ships unload/load cargo using your Cranes (15 cargo per crane per day).",
      "Unloading earns $10/cargo, loading earns $15/cargo; a fully served ship departs for a $500 bonus.",
      "Warehouses store port cargo. Max capacity = Warehouses × 100.",
      "Ships waiting more than 5 days leave: -15 reputation and the rival port gains money.",
      "You lose if reputation hits 0, money drops below -$2000, the rival hits the target, or the day limit ends.",
    ]),
    section("Controls", [
      "Build Crane / Build Warehouse - invest (costs scale per level).",
      "Next Day - resolve cargo, upkeep, new ships and the rival's move.",
      "1 crane · 2 warehouse · Space/Enter next day (or next level when the level is over) · R restart · N next level when the level is over.",
      "H help · C cheats · P pause · Esc closes dialogs.",
      "On touch screens use the pad buttons: Crane, Warehouse and Next Day.",
    ]),
    section("Campaign", [
      "Winning unlocks the next level and saves your best money. Cheats mark the level and skip saving.",
      "Progress is stored under gamespace.v2.port-empire-tycoon.",
    ]),
  );
}

export const portEmpireTycoonGame: GameDefinition = {
  meta: {
    id: "port-empire-tycoon",
    name: "Port Empire",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Manage a bustling harbor: build cranes and warehouses, serve ships and grow your balance. 100 handcrafted levels, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "day", label: "DAY", initial: "0/10" },
      { key: "money", label: "MONEY", initial: "$5,000" },
      { key: "target", label: "TARGET", initial: "$8,400" },
      { key: "rep", label: "REP", initial: "100" },
      { key: "cargo", label: "CARGO", initial: "0/200" },
      { key: "rival", label: "RIVAL", initial: "—" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "crane", label: "Crane" },
        { id: "warehouse", label: "Warehouse" },
        { id: "next_day", label: "Next Day", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new PortEmpireTycoonGame(shell);
  },
};

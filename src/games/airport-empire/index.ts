import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { AirportEmpireScene } from "./scene";

class AirportEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: AirportEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new AirportEmpireScene(shell, {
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
    this.scene.openCheatDialog();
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
      "Reach the level's cash target before the clock runs out and before the rival airline does.",
      "The rival climbs toward the same target on a fixed pace: build early or you will be overtaken.",
      "Levels 1-100 are the handcrafted campaign; level 101+ is the endless generated campaign.",
    ]),
    section("Buildings", [
      "Runway: +2 passengers per second; +5 reputation when built.",
      "Terminal: +5 passengers per second; +10 reputation when built.",
      "Shop: +20% cash-in value for every shop; +2 reputation when built.",
      "Tower: +$10 per second passive income; +20 reputation when built.",
    ]),
    section("How to play", [
      "Passengers pile up automatically. Press Collect to turn them into cash.",
      "Upgrades get more expensive as the building level grows, scaled by the level's cost modifier.",
      "Airport events (rush, holiday boom, strike, maintenance fee) follow the level script.",
      "Collecting can win the level: the banner appears when one cash-in reaches the target.",
    ]),
    section("Controls", [
      "1-4 build runway, terminal, shop and tower · Space or Enter collects · R restarts.",
      "H help · C cheats · P pause · Esc closes dialogs.",
      "On touch screens use the pad buttons: one per building plus Collect.",
    ]),
    section("Campaign", [
      "Winning unlocks the next level and saves your best cash. Cheats mark the level and skip saving.",
      "Progress is stored under gamespace.v2.airport-empire.",
    ]),
  );
}

export const airportEmpireGame: GameDefinition = {
  meta: {
    id: "airport-empire",
    name: "Airport Empire",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Grow a 100-level airport empire, then endless levels from 101+: hit the cash target before time runs out and before the rival airline catches up.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "money", label: "MONEY", initial: "$0" },
      { key: "target", label: "TARGET", initial: "$0" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "rival", label: "RIVAL", initial: "$0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "runway", label: "Runway" },
        { id: "terminal", label: "Terminal" },
        { id: "shop", label: "Shop" },
        { id: "tower", label: "Tower" },
        { id: "collect", label: "Collect", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new AirportEmpireGame(shell);
  },
};

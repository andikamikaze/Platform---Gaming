import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { PublicEmpireTycoonScene } from "./scene";

class PublicEmpireTycoonGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: PublicEmpireTycoonScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new PublicEmpireTycoonScene(shell, {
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
      "Reach the level's money target before the clock runs out and before the city's reputation drops to 0.",
      "Passengers pile up at six stops. Send buses onto routes: they board waiting passengers and pay a fare for every one.",
      "A stop that overflows drains reputation, so upgrade stop capacity when terminals get crowded.",
      "Levels 1-100 are the handcrafted campaign; level 101+ is the endless generated campaign.",
    ]),
    section("Routes", [
      "Red route: Terminal A -> Pasar -> Stasiun.",
      "Blue route: Kampus -> Mall -> Terminal B.",
      "Green route: Terminal A -> Mall -> Stasiun.",
      "Only one bus can wait at a route's first stop at a time; a loop takes a while, so spread buses across routes.",
    ]),
    section("Economy", [
      "Sending a bus costs $100 (scaled by the level's cost modifier); an upgrade costs $300.",
      "Each boarded passenger pays $10 scaled by the level's fare modifier.",
      "An upgrade adds +15 capacity to every stop, which stops reputation loss.",
      "When a bus finishes its loop it empties; passengers already paid when they boarded.",
    ]),
    section("Controls", [
      "1-3 send a bus on the red, blue and green route · U upgrades stops · R restarts.",
      "H help · C cheats · P pause · Esc closes dialogs.",
      "On touch screens use the pad buttons: Red, Blue and Green send a bus on that route; Upgrade expands every stop.",
      "The four buttons on the board mirror the pad and show the cost plus the passengers waiting on that route.",
    ]),
    section("HUD", [
      "LEVEL is the current level (101+ shows ENDLESS), MONEY is your cash, TARGET is the win amount, TIME is the clock left.",
      "REPUTATION is the city's public trust, FLEET is the number of buses running and BEST is your saved record for this level.",
      "The satisfaction panel also shows the fleet and upgrade counts.",
    ]),
    section("Campaign", [
      "Winning unlocks the next level and saves your best money. Cheats mark the level and skip saving.",
      "Progress is stored under gamespace.v2.public-empire-tycoon.",
    ]),
  );
}

export const publicEmpireTycoonGame: GameDefinition = {
  meta: {
    id: "public-empire-tycoon",
    name: "Public Empire Tycoon",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Run a city bus network: dispatch fleets, carry passengers and keep the terminals from overflowing. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "money", label: "MONEY", initial: "$0" },
      { key: "target", label: "TARGET", initial: "$0" },
      { key: "time", label: "TIME", initial: "0s" },
      { key: "reputation", label: "REPUTATION", initial: "100%" },
      { key: "buses", label: "FLEET", initial: "0 Bus" },
      { key: "best", label: "BEST", initial: "—" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "route1", label: "Red" },
        { id: "route2", label: "Blue" },
        { id: "route3", label: "Green" },
        { id: "upgrade", label: "Upgrade", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new PublicEmpireTycoonGame(shell);
  },
};

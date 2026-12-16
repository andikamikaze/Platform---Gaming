import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, cheatToggle } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { CROPS, CROP_IDS, WITHER_MS } from "./logic";
import { FarmScene } from "./scene";

class FarmingMiniGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: FarmScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new FarmScene(shell, {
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
    this.shell.showCheats(() => {
      const flags = this.scene.cheatFlags();
      return {
        note: "Assisted runs never record a best time.",
        sections: [
          cheatSection("toggles", "Toggles", [
            cheatToggle("water", "Unlimited water", flags.water, () => this.scene.runCheat("water")),
            cheatToggle("speed", "Fast run", flags.speed, () => this.scene.runCheat("speed")),
            cheatToggle("freeze", "Freeze time", flags.freeze, () => this.scene.runCheat("freeze")),
          ]),
          cheatSection("actions", "Actions", [
            cheatAction("coins", "+100 coins", () => this.scene.runCheat("coins")),
            cheatAction("grow", "Ripen crops", () => this.scene.runCheat("grow")),
            cheatAction("time", "+30 seconds", () => this.scene.runCheat("time")),
            cheatAction("win", "Instant win", () => this.scene.runCheat("win")),
            cheatAction("hint", "Hint", () => this.scene.showHint()),
          ]),
          cheatSection("campaign", "Campaign", [
            cheatAction("prev", "Previous level", () => {
              this.shell.hideDialog("cheats");
              this.scene.changeLevel(-1);
            }),
            cheatAction("next", "Next level", () => {
              this.shell.hideDialog("cheats");
              this.scene.changeLevel(1);
            }),
          ]),
        ],
      };
    });
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  const cropLines = CROP_IDS.map((id) => {
    const crop = CROPS[id];
    return `${crop.name}: costs ${crop.cost}, grows in ${crop.growMs / 1000}s, sells for ${crop.sell}, water lasts ${crop.waterMs / 1000}s.`;
  });

  return h(
    "div",
    {},
    section("Goal", [
      "Campaign mode: 100 handcrafted daily scenarios, then endless 101+ with a seeded generator. Every level has its own coin target, season length, budget and weather events.",
      "Reach the coin target before the season ends. Harvested crops go to your bag - stand near the wooden bin by the house and use the tool to sell everything.",
      `Crops only grow while the soil is wet. ${WITHER_MS / 1000} seconds dry and the crop withers. Refill the watering can at the pond.`,
      "Single player: no bots and no online opponents. Find your own rhythm before the season runs out.",
    ]),
    section("Desktop (keyboard & mouse)", [
      "WASD / arrows: walk · click a tile: use the selected tool there · E / Space: use the tool on the tile ahead.",
      "1-4: pick a tool · Tab / Q: change seed · H: help · C: cheats · P: pause · R: restart the level · Esc: close panels.",
      "Enter / N / Space on the result dialog: next level · R: replay it.",
    ]),
    section("Mobile (touch)", [
      "Pad arrows: walk · Use: act on the tile ahead · tap a tile to use the selected tool there.",
      "Tool and Seed cycle the selected tool and seed; Hint explains what is in reach.",
    ]),
    section("Tools", [
      "Hoe: turn grass into tilled soil (and clear withered crops).",
      "Seed: plant on an empty tilled plot (coins are deducted automatically).",
      "Water: water planted crops; use it on the pond to refill the can.",
      "Harvest: pick ripe crops. Near the wooden bin, Use sells the whole bag - any tool works there.",
    ]),
    section("HUD", [
      "LEVEL: campaign level or endless E-number · COINS: your money · TIME: seconds left this season.",
      "WATER: can charges left (or ∞ with the cheat) · TOOL: current tool · seed.",
      "TARGET: coins needed to win · BAG: harvested carrot/tomato/pumpkin · BEST: your best time.",
    ]),
    section("Crops", cropLines),
    section("Campaign", [
      `Levels 1-${CAMPAIGN_LEVELS} are the handcrafted scenarios from the original game.`,
      "Level 101+ is the deterministic endless generator (same seed, same farm).",
      "Progress and best times are saved in gamespace.v2.farming.",
    ]),
  );
}

export const farmingMiniGame: GameDefinition = {
  meta: {
    id: "farming",
    name: "Farming",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Run the farm: till, plant, water, harvest and sell before the season ends. 100 scenarios, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "coins", label: "COINS", initial: "20" },
      { key: "time", label: "TIME", initial: "240" },
      { key: "water", label: "WATER", initial: "6/6" },
      { key: "tool", label: "TOOL", initial: "Hoe \u00b7 Carrot" },
      { key: "target", label: "TARGET", initial: "250" },
      { key: "bag", label: "BAG", initial: "0/0/0" },
      { key: "best", label: "BEST", initial: "\u2013" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "use", label: "Use", variant: "primary" },
        { id: "tool", label: "Tool", variant: "ghost" },
        { id: "seed", label: "Seed", variant: "ghost" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new FarmingMiniGame(shell);
  },
};

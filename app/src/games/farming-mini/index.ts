import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { CROPS, CROP_IDS, WITHER_MS, type CheatId } from "./logic";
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
    const flags = this.scene.cheatFlags();
    const toggle = (on: boolean, text: string): string => `${on ? "\u2713 " : ""}${text}`;
    const run = (id: CheatId): void => {
      this.scene.runCheat(id);
      this.cheats();
    };
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Assisted runs never record a best time.",
      }),
      actions: [
        { label: toggle(flags.water, "Unlimited water"), close: false, onClick: () => run("water") },
        { label: toggle(flags.speed, "Fast run"), close: false, onClick: () => run("speed") },
        { label: toggle(flags.freeze, "Freeze time"), close: false, onClick: () => run("freeze") },
        { label: "+100 coins", close: false, onClick: () => run("coins") },
        { label: "Ripen crops", close: false, onClick: () => run("grow") },
        { label: "+30 seconds", close: false, onClick: () => run("time") },
        { label: "Instant win", close: false, onClick: () => run("win") },
        { label: "Hint", close: false, onClick: () => this.scene.showHint() },
        { label: "Previous level", onClick: () => this.scene.changeLevel(-1) },
        { label: "Next level", onClick: () => this.scene.changeLevel(1) },
      ],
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
      "Reach the coin target before the season ends. Harvested crops go to your bag - sell everything at the wooden bin near the house.",
      `Crops only grow while the soil is wet. ${WITHER_MS / 1000} seconds dry and the crop withers. Refill the watering can at the pond.`,
      "Single player: no bots and no online opponents. Find your own rhythm before the season runs out.",
    ]),
    section("Desktop (keyboard & mouse)", [
      "WASD / arrows: walk · click a tile: use the tool · E / Space: use the tool ahead.",
      "1-4: pick a tool · Tab / Q: change seed · H: help · C: cheats · P: pause · R: restart the level · Esc: close panels.",
    ]),
    section("Mobile (touch)", [
      "Pad arrows: walk · Use: act on the tile ahead · tap a tile to use the tool there.",
      "Tool and Seed cycle the selected tool and seed; Hint explains what is in reach.",
    ]),
    section("Tools", [
      "Hoe: turn grass into tilled soil (and clear withered crops).",
      "Seed: plant on an empty tilled plot (coins are deducted automatically).",
      "Water: water planted crops; use it on the pond to refill the can.",
      "Harvest: pick ripe crops; standing near the bin sells the whole bag.",
    ]),
    section("Crops", cropLines),
    section("Campaign", [
      `Levels 1-${CAMPAIGN_LEVELS} are the handcrafted scenarios from the original game.`,
      "Level 101+ is the deterministic endless generator (same seed, same farm).",
      "Progress and best times are saved in gamespace.v2.farming-mini.",
    ]),
  );
}

export const farmingMiniGame: GameDefinition = {
  meta: {
    id: "farming-mini",
    name: "Farming Mini",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Run the farm: till, plant, water, harvest and sell before the season ends. 100 scenarios, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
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

import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_MAX, LIVESTOCK_IDS, SPECIES, formatMoney } from "./logic";
import { LivestockScene } from "./scene";
import type { LivestockCheatId } from "./session";

class LivestockEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: LivestockScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new LivestockScene(shell, {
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
    const run = (id: LivestockCheatId): void => {
      this.scene.runCheat(id);
      this.cheats();
    };
    this.shell.showCheats({
      note: "Assisted runs never record a best or unlock the next level.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("money", "+$1,000", () => run("money")),
          cheatAction("feed", "+100 feed", () => run("feed")),
          cheatAction("mature", "Mature the herd", () => run("mature")),
          cheatAction("win", "Instant win", () => run("win"), { variant: "primary" }),
        ]),
        cheatSection("campaign", "Campaign", [
          cheatAction("prev", "Previous level", () => this.scene.changeLevel(-1)),
          cheatAction("next", "Next level", () => this.scene.changeLevel(1)),
        ]),
      ],
    });
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  const speciesLines = LIVESTOCK_IDS.map((id) => {
    const species = SPECIES[id];
    return `${species.label}: buy ${formatMoney(species.cost)}, sell ${formatMoney(species.sell)}, eats ${species.upkeep} feed per day.`;
  });

  return h(
    "div",
    {},
    section("Goal", [
      `Reach the money target before the day limit runs out. Levels 1-${CAMPAIGN_MAX} are handcrafted scenarios; 101+ is the endless seeded generator.`,
      "Your starting money counts towards the target. Buying, feeding and selling all happen on the same day.",
      "Each day has a limited number of sales (usually one species). The SALES chip shows today's sales used against the daily quota.",
      "Next Day charges feed for the animals still in the barn. Starving animals lose maturity.",
    ]),
    section("Livestock & economy", [
      ...speciesLines,
      "All animals of one species share one maturity bar: buy many first, feed them to 100%, then sell them together.",
      "One feed unit raises maturity by 5%. Feed is bought in batches of ten.",
      "Buy and sell prices change per level (see the level note on the board).",
    ]),
    section("Controls", [
      "Click a management button on the board, or press 1-3 / Left-Right to select a species.",
      "1-3 or Left/Right select a species · B (or Space/Enter) buys the maximum · S sells · F feeds 10 · G buys feed · N next day.",
      "R restarts the level · H help · C cheats · P/Esc pause. On the result dialog: R replays, Enter/N/Space continues.",
      "Touch pad: Select cycles species; Buy, Sell, Feed and Next Day act on the barn. Buy Feed is on the board or the G key.",
    ]),
    section("Campaign", [
      `Levels 1-${CAMPAIGN_MAX} are the handcrafted scenarios from the original game.`,
      "Level 101+ is the deterministic endless generator (same seed, same market).",
      "Progress and best money per level are saved in gamespace.v2.livestock-empire.",
    ]),
    section("Tips", [
      "Focus on one species per day so feed is not wasted across herds.",
      "Sell before ending the day to avoid paying feed for animals left in the barn.",
      "With little money chickens are the most flexible; with a big budget every species pays off.",
    ]),
  );
}

export const livestockEmpireGame: GameDefinition = {
  meta: {
    id: "livestock-empire",
    name: "Livestock Empire",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Kelola peternakanmu, beli ternak, beri pakan, dan jual saat mereka dewasa untuk mendapatkan keuntungan! 100 level handcrafted, lalu endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "day", label: "DAY", initial: "1/2" },
      { key: "money", label: "MONEY", initial: "$100" },
      { key: "target", label: "TARGET", initial: "$150" },
      { key: "feed", label: "FEED", initial: "10" },
      { key: "sales", label: "SALES", initial: "0/1" },
      { key: "best", label: "BEST", initial: "\u2013" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "select", label: "Select" },
        { id: "buy", label: "Buy", variant: "primary" },
        { id: "sell", label: "Sell" },
        { id: "feed", label: "Feed" },
        { id: "next", label: "Next Day" },
      ],
    },
  },
  create({ shell }) {
    return new LivestockEmpireGame(shell);
  },
};

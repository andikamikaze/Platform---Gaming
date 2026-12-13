import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { CAMPAIGN_LEVELS } from "./levels";
import { CROPS, CROP_IDS } from "./logic";
import { AgricultureEmpireScene } from "./scene";

class AgricultureEmpireGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: AgricultureEmpireScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new AgricultureEmpireScene(shell, {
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
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Using any cheat marks this run: campaign progress and best earnings are not saved.",
      }),
      actions: [
        { label: "+Rp 100", close: false, onClick: () => this.scene.runCheat("money") },
        { label: "Ripen crops", close: false, onClick: () => this.scene.runCheat("grow") },
        { label: "+30 seconds", close: false, onClick: () => this.scene.runCheat("time") },
        { label: "Win now", close: false, onClick: () => this.scene.runCheat("win") },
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
    return `${crop.name}: seed Rp ${crop.cost}, sells for Rp ${crop.sell}, grows in ${crop.growthTime / 1000}s.`;
  });

  return h(
    "div",
    {},
    section("Campaign", [
      `Levels 1-${CAMPAIGN_LEVELS} are the handcrafted farm seasons from the original game, then endless 101+ from a seeded generator.`,
      "Every level has a money target and a time limit. Reach the target before the season ends to unlock the next level.",
      "Losing or running out of time replays the same level. Progress is saved in gamespace.v2.agriculture-empire.",
    ]),
    section("Rules", [
      "Pick a seed (Wheat, Corn or Tomato) and tap an empty plot to plant it.",
      "Wait for the crop to grow - the green bar shows its progress.",
      "Pick Harvest and tap a ripe crop to sell it for coins.",
      "Reinvest the coins in better seeds. You have 36 plots on a 6x6 field.",
    ]),
    section("Crops", cropLines),
    section("Level modifiers", [
      "Sell price, seed price and growth speed can differ per level (see the level note above the field).",
      "Short season: favour fast crops like wheat. Expensive seeds: keep the field planted.",
    ]),
    section("Desktop", [
      "1-4 pick a seed or the harvest basket · arrows/WASD move the cursor · Enter/Space use it.",
      "Click or tap any plot directly. H help · C cheats · P pause · R restart · Esc close panels.",
    ]),
    section("Mobile", [
      "Tap a plot to plant or harvest with the selected tool.",
      "The pad buttons pick a seed, the basket or use the selected plot; the D-pad moves the cursor.",
    ]),
  );
}

export const agricultureEmpireGame: GameDefinition = {
  meta: {
    id: "agriculture-empire",
    name: "Agriculture Empire",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Plant, harvest and sell across a 6x6 farm. 100 handcrafted seasons, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "money", label: "MONEY", initial: "Rp 0" },
      { key: "target", label: "TARGET", initial: "Rp 0" },
      { key: "time", label: "TIME", initial: "0s" },
      { key: "tool", label: "TOOL", initial: "Gandum" },
      { key: "best", label: "BEST", initial: "–" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "wheat", label: "🌾" },
        { id: "corn", label: "🌽" },
        { id: "tomato", label: "🍅" },
        { id: "harvest", label: "🧺" },
        { id: "ok", label: "✓", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new AgricultureEmpireGame(shell);
  },
};

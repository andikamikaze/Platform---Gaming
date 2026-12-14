/*
 * Ship Simulator - arcade sailing migrated from Gaming/ship-simulator.js.
 * Campaign progress is stored under gamespace.v2.ship-simulator; the legacy
 * shipSimulatorCampaignV1 / shipSimulatorBest keys are intentionally ignored.
 */
import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { ShipSimulatorScene } from "./scene";

class ShipSimulatorGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: ShipSimulatorScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new ShipSimulatorScene(shell, { onHelp: () => this.help() });
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.shell.hideDialog("result");
    this.shell.showDialog("help", {
      title: "How to play - Ship Simulator",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.scene.showCheats();
  }

  destroy(): void {}
}

function helpBody(): HTMLElement {
  const section = (title: string, items: string[]): HTMLElement =>
    h("div", {}, h("h3", { text: title }), h("ul", {}, items.map((item) => h("li", { text: item }))));

  return h(
    "div",
    {},
    section("Rules", [
      "Steer your ship along the bottom of the sea and avoid the falling rocks - each hit costs one life.",
      "Collect coins to add score; simply surviving a spawn also adds a point. The sea gets faster as the mission goes on.",
      "Reach the target score before the time limit runs out. You lose when the clock expires or all lives are gone.",
      "Campaign: 100 handcrafted missions. From level 101 the deterministic endless generator takes over.",
    ]),
    section("Controls", [
      "A/D or the left/right arrow keys steer. Hold the left or right half of the sea on touch screens.",
      "H: help \u00b7 P: pause \u00b7 R: restart \u00b7 Enter: next/retry after a result \u00b7 Esc: close panels.",
      "The touch pad mirrors the same controls: hold the arrows to steer and press Restart to replay.",
    ]),
    section("Modifiers", [
      "Gold coins: coins are worth more points.",
      "Tailwind: the ship steers faster.",
      "Heavy rocks: falling rocks have a larger collision radius.",
    ]),
    section("Levels", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is a deterministic endless generator.",
      "Win a mission to unlock the next one. The best score is kept for the whole campaign.",
      "Progress is stored under gamespace.v2.ship-simulator; old progress is intentionally reset.",
    ]),
  );
}

export const shipSimulatorGame: GameDefinition = {
  meta: {
    id: "ship-simulator",
    name: "Ship Simulator",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Steer a ship through falling reefs, grab coins and hit the target score across 100 handcrafted sea missions, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "Lv 1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "target", label: "TARGET", initial: "40" },
      { key: "time", label: "TIME", initial: "38" },
      { key: "lives", label: "LIVES", initial: "3" },
      { key: "best", label: "BEST", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "\u25c0" },
        { id: "right", label: "\u25b6" },
        { id: "restart", label: "Restart" },
      ],
    },
  },
  create({ shell }) {
    return new ShipSimulatorGame(shell);
  },
};

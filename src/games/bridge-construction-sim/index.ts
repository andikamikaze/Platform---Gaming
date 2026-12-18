import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { BridgeConstructionScene } from "./scene";

class BridgeConstructionSimGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: BridgeConstructionScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new BridgeConstructionScene(shell, {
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
    this.shell.showCheats({
      note: "Testing helpers. Cheat runs do not save progress or a best score.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("budget", "+$500 budget", () => {
            this.shell.hideDialog("cheats");
            this.scene.cheatBudget();
          }),
          cheatAction(
            "truss",
            "Build reference truss",
            () => {
              this.shell.hideDialog("cheats");
              this.scene.cheatAutoBuild();
            },
            { variant: "primary" },
          ),
          cheatAction("skip", "Skip level", () => {
            this.shell.hideDialog("cheats");
            this.scene.cheatSkip();
          }),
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
    section("Rules", [
      "Click two nodes (dots) to build a connecting beam. Each beam costs $50.",
      "Bank nodes on the left and right shores are pinned and never move.",
      "The red node at the top centre is the load; it gets extra gravity during the test.",
      "Press Test bridge: the bridge must hold until the target frame count without the load dropping past the deck.",
      "Leftover budget when the level is complete counts as your score.",
    ]),
    section("Controls", [
      "Click or tap a node, then another node, to build a beam.",
      "T or Enter tests the bridge, R resets the level, X removes all beams.",
      "H opens help, C opens cheats, P pauses; Esc closes dialogs.",
      "The touch pad carries Test, Reset and Clear.",
    ]),
    section("Campaign", [
      "Levels 1-100 are handcrafted; progress saves automatically when you win.",
      "Level 101+ is an endless generator: span, load and target rise slowly.",
      "Every level has its own span, budget, load and target.",
      "Progress and best budget live in gamespace.v2.bridge-construction-sim.",
    ]),
  );
}

export const bridgeConstructionSimGame: GameDefinition = {
  meta: {
    id: "bridge-construction-sim",
    name: "Bridge Construction Simulator",
    category: "puzzle",
    catLabel: "Simulasi",
    description:
      "Build a bridge from nodes and beams, then test it against the load. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "target", label: "TARGET", initial: "240f" },
      { key: "score", label: "BUDGET", initial: "$0" },
      { key: "best", label: "BEST", initial: "$0" },
      { key: "time", label: "TIME", initial: "0:00" },
      { key: "beams", label: "BEAMS", initial: "0" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "test", label: "Test", variant: "primary" },
        { id: "reset", label: "Reset" },
        { id: "clear", label: "Clear", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new BridgeConstructionSimGame(shell);
  },
};

import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MiniCityBuilderScene } from "./scene";

class MiniCityBuilderGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MiniCityBuilderScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MiniCityBuilderScene(shell, {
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
      note: "Using any cheat marks this match: progress and best score are not saved.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("money", "+500 cash", () => scene.cheat("money")),
          cheatAction("fill", "Fill all housing", () => scene.cheat("fill")),
          cheatAction("happy", "Max happiness", () => scene.cheat("happy")),
          cheatAction("free", "Free builds", () => scene.cheat("free")),
          cheatAction("upkeep", "No upkeep", () => scene.cheat("upkeep")),
          cheatAction("win", "Win now", () => scene.cheat("win")),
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
      "Reach the level's citizen target before the round limit ends.",
      "Too many bankruptcies (cash below zero) and the city fails.",
      "One action per round: build, demolish (half refund) or pass. Then taxes collect, the city grows and scenario events may fire.",
    ]),
    section("City rules", [
      "Everything must touch a road. Water is blocked.",
      "Follow the demand bars: R housing, C shops, I factories, O offices. High demand means faster growth and better income.",
      "Happiness fills housing. Parks and landmarks raise it; factories drag it down. Jobs attract residents.",
    ]),
    section("Desktop", [
      "Click to build, right-click to demolish, wheel to cycle buildings, 1-8 to pick one.",
      "Arrows or WASD move the cursor, Enter builds, Space passes, X (or Delete) demolishes.",
      "Q/E cycle buildings, D toggles demolish mode, V toggles the touch pad.",
      "I hint, H help, C cheats, P pause, R restart.",
    ]),
    section("Mobile", [
      "Tap the grid to build, or use the pad: arrows move the cursor, Build places, Demolish removes, Cycle switches the building.",
      "Pass ends the round, Hint suggests a move; the Pad button (or V) shows and hides the touch pad.",
    ]),
    section("HUD", [
      "LEVEL: campaign level (101+ is endless) · CASH: treasury · NET: income minus upkeep each round.",
      "POP: citizens / target · HAPPY: approval % · ROUND: this round / limit · STRIKES: bankruptcies / limit.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted scenarios; 101+ is the endless generated campaign.",
      "Winning unlocks the next level and saves the best score. Progress is stored under gamespace.v2.city-builder.",
    ]),
  );
}

export const miniCityBuilderGame: GameDefinition = {
  meta: {
    id: "city-builder",
    name: "City Builder",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Build a thriving city: place buildings beside roads, follow demand bars and keep the treasury alive. 100 scenarios, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "money", label: "CASH", initial: "140" },
      { key: "net", label: "NET", initial: "+0" },
      { key: "pop", label: "POP", initial: "6/25" },
      { key: "happy", label: "HAPPY", initial: "50%" },
      { key: "round", label: "ROUND", initial: "1/40" },
      { key: "strikes", label: "STRIKES", initial: "0/3" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "cycle", label: "Cycle", variant: "ghost" },
        { id: "ok", label: "Build", variant: "primary" },
        { id: "del", label: "Demolish", variant: "ghost" },
        { id: "pass", label: "Pass" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new MiniCityBuilderGame(shell);
  },
};

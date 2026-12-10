import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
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
    this.shell.showDialog("cheats", {
      title: "Cheats",
      body: h("p", {
        class: "shell-cheat-note",
        text: "Using any cheat marks this match: progress and best score are not saved.",
      }),
      actions: [
        { label: "+500 cash", close: false, onClick: () => scene.cheat("money") },
        { label: "Fill all housing", close: false, onClick: () => scene.cheat("fill") },
        { label: "Max happiness", close: false, onClick: () => scene.cheat("happy") },
        { label: "Free builds", close: false, onClick: () => scene.cheat("free") },
        { label: "No upkeep", close: false, onClick: () => scene.cheat("upkeep") },
        { label: "Win now", close: false, onClick: () => scene.cheat("win") },
      ],
    });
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
      "Arrows or WASD move the cursor, Enter builds, Space passes, X demolishes.",
      "Q/E cycle, D toggles demolish mode, V toggles the touch pad.",
      "H help, C cheats, P pause, R restart.",
    ]),
    section("Mobile", [
      "Tap the grid to build, or use the pad: arrows move, check builds, backspace demolishes, recycle cycles.",
      "The Pad button (or V) shows and hides the touch pad.",
    ]),
    section("Campaign", [
      "Levels 1-100 are the handcrafted scenarios; 101+ is the endless generated campaign.",
      "Winning unlocks the next level and saves the best score. Progress is stored under gamespace.v2.mini-city-builder.",
    ]),
  );
}

export const miniCityBuilderGame: GameDefinition = {
  meta: {
    id: "mini-city-builder",
    name: "Mini City Builder",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Build a thriving city: place buildings beside roads, follow demand bars and keep the treasury alive. 100 scenarios, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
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
        { id: "cycle", label: "⟳" },
        { id: "ok", label: "✓", variant: "primary" },
        { id: "del", label: "⌫" },
        { id: "pass", label: "Pass" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new MiniCityBuilderGame(shell);
  },
};

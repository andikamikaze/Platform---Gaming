import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { CarDrivingScene } from "./scene";

class CarDrivingSimulatorGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: CarDrivingScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new CarDrivingScene(shell, { onHelp: () => this.help() });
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
    this.shell.hideDialog("result");
    this.shell.showDialog("help", {
      title: "How to play",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    this.shell.showCheats({ sections: [] });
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
      "Reach the target score before the timer runs out. Every obstacle you pass gives 10 score.",
      "Crashing into a car or letting the clock hit zero fails the level; you can replay it or move on once the target is reached.",
      "Traffic gets faster as your score grows, so the road keeps tightening around you.",
    ]),
    section("Controls", [
      "Left / Right or A / D steer. Tap or hold the left/right half of the road on touch screens.",
      "Space / Enter starts a run, H opens help, P pauses, R restarts, [ / ] change level, B toggles the touch pad.",
      "The touch pad mirrors the same controls: hold the arrows to steer and press Start to begin.",
    ]),
    section("Hazards & modifiers", [
      "Blue traffic comes at you from the top of the road - stay out of its lane.",
      "Trucks are wider and longer; rush-hour levels spawn traffic faster.",
      "Narrow-road levels pull the edges in, night levels darken the view, crosswind makes obstacles drift sideways and acceleration levels speed up faster.",
    ]),
    section("Levels", [
      "Levels 1-100 are the handcrafted legacy campaign; 101+ is the deterministic endless generator.",
      "Win a level to unlock the next one. The best score is kept for the whole campaign.",
      "Progress is stored under gamespace.v2.car-driving-simulator; old progress is intentionally reset.",
    ]),
  );
}

export const carDrivingSimulatorGame: GameDefinition = {
  meta: {
    id: "car-driving-simulator",
    name: "Car Driving Simulator",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Drive through oncoming traffic, reach the target score and survive 100 handcrafted road levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "Lv 1/100" },
      { key: "road", label: "ROAD", initial: "Mulai Menyetir" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "target", label: "TARGET", initial: "40" },
      { key: "time", label: "TIME", initial: "40" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "left", label: "\u25c0" },
        { id: "right", label: "\u25b6" },
        { id: "start", label: "Start", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new CarDrivingSimulatorGame(shell);
  },
};

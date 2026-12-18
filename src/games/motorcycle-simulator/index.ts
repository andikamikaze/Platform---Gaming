import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatSection, cheatToggle, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { MotorcycleSimulatorScene } from "./scene";
import { CHEAT_LIST } from "./session";

class MotorcycleSimulatorGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: MotorcycleSimulatorScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new MotorcycleSimulatorScene(shell, {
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
    this.shell.showCheats(() => ({
      note: "Cheat runs still ride, but they do not save best scores or unlock missions.",
      sections: [
        cheatSection(
          "toggles",
          "Toggles",
          CHEAT_LIST.map(([key, label, description]) =>
            cheatToggle(key, label, scene.cheatEnabled(key), () => scene.toggleCheat(key), {
              hint: description,
            }),
          ),
        ),
      ],
    }));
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
      "Ride down the road, dodge the traffic and collect yellow coins.",
      "Every mission has a score target and a time limit: reach the target before the clock runs out without crashing.",
      "Coins give +10 score; staying alive gives a steady trickle, and the bike gets faster as the score rises.",
      "The bike carries momentum: it leans into a turn and keeps sliding when you let go, so start dodging early.",
      "Throttle pays more score but closes gaps faster; braking slows traffic but also slows your score trickle.",
      "Clearing a mission unlocks the next one. Level 100 opens the endless 101+ generator.",
    ]),
    section("Controls", [
      "Left / Right arrows or A / D steer the bike.",
      "Up / W throttles and Down / S brakes. Drag on the road or use the touch stick on mobile (stick up/down = throttle/brake).",
      "P or Esc pauses, R restarts, H opens help, C opens cheats, I toggles the hint, L opens missions.",
      "[ / ] jump to the previous / next unlocked mission.",
    ]),
    section("Hint & cheats", [
      "Hint shows the drifting safe corridor the road spawns around.",
      "Cheats: autopilot (the reference bot rides), invincible and slow traffic.",
      "Cheat runs do not save best scores or campaign progress.",
    ]),
    section("Progress", [
      "Best score and unlocked missions are saved under gamespace.v2.motorcycle-simulator.",
      "Levels 1-100 are the handcrafted legacy missions; 101+ is the deterministic endless generator.",
    ]),
  );
}

export const motorcycleSimulatorGame: GameDefinition = {
  meta: {
    id: "motorcycle-simulator",
    name: "Motorcycle Simulator",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Ride a motorcycle, dodge traffic and collect coins to reach the target score before the clock runs out. 100 handcrafted missions, endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "target", label: "TARGET", initial: "40" },
      { key: "time", label: "TIME", initial: "18s" },
      { key: "status", label: "STATUS", initial: "READY" },
      { key: "lvlname", label: "MISSION", initial: "1 · First Ride" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "levels", label: "Missions", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    return new MotorcycleSimulatorGame(shell);
  },
};

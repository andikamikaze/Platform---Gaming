import { h } from "../../app/dom";
import type { GameDefinition, GameInstance } from "../../engine/types";
import { cheatAction, cheatSection, type CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TrainSimulatorScene } from "./scene";

class TrainSimulatorGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly shell: GameShell;
  private readonly scene: TrainSimulatorScene;

  constructor(shell: GameShell) {
    this.shell = shell;
    this.scene = new TrainSimulatorScene(shell, { onHelp: () => this.help() });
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
    this.shell.showDialog("help", {
      title: "How to play - Train Simulator",
      wide: true,
      body: helpBody(),
      actions: [{ label: "Got it", variant: "primary" }],
    });
  }

  cheats(): void {
    const run = (action: () => void): void => {
      action();
      this.shell.hideDialog("cheats");
    };
    this.shell.showCheats({
      note: "Cheats are for fun: campaign progress is not saved while a cheat is active.",
      sections: [
        cheatSection("actions", "Actions", [
          cheatAction("time", "+30 seconds", () => run(() => this.scene.addTimeCheat())),
          cheatAction("money", "+Rp500 balance", () => run(() => this.scene.addMoneyCheat())),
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
      "Stop the train inside the platform zone, as close to the station centre as possible.",
      "Reach the level's money TARGET before WAKTU runs out. Stopping outside the platform, passing the station, or running out of time fails the level.",
    ]),
    section("Controls", [
      "Gas / Up / W: +5 km/h. Brake / Down / S: -10 km/h, weakened by bad weather.",
      "R restarts the level, H opens help, B toggles the touch pad, P or Esc pauses. The pad mirrors gas and brake - hold a pad button to repeat.",
    ]),
    section("HUD", [
      "LEVEL is the route, SALDO the balance you would finish with if you stopped now, TARGET the money you must reach.",
      "WAKTU counts down the time limit, KECEPATAN is your speed, JARAK is the distance left to the station, CUACA the weather.",
    ]),
    section("Economy", [
      "Earnings = route fare + accuracy bonus + punctuality bonus, minus operating cost.",
      "SALDO is the projected result if you stopped right now; TARGET is the money you must reach.",
      "Operating cost grows every second and every metre. Rain and storms weaken the brakes; tailwind makes the train harder to slow.",
    ]),
    section("Campaign", [
      "100 handcrafted levels, then the endless generator from level 101+.",
      "Progress is saved in this browser under the v2 namespace when you clear a level without cheats.",
    ]),
  );
}

export const trainSimulatorGame: GameDefinition = {
  meta: {
    id: "train-simulator",
    name: "Train Simulator",
    category: "simulation",
    catLabel: "Simulation",
    description:
      "Drive a train, manage speed and stop exactly at the station. 100 handcrafted routes, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "Lv 1/100" },
      { key: "money", label: "SALDO", initial: "Rp0" },
      { key: "target", label: "TARGET", initial: "Rp0" },
      { key: "time", label: "WAKTU", initial: "--:--" },
      { key: "speed", label: "KECEPATAN", initial: "0 km/h" },
      { key: "distance", label: "JARAK", initial: "0 m" },
      { key: "weather", label: "CUACA", initial: "Cerah" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "gas", label: "Gas" },
        { id: "brake", label: "Rem" },
      ],
    },
  },
  create({ shell }) {
    return new TrainSimulatorGame(shell);
  },
};

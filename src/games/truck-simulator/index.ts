import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { TruckSimulatorScene } from "./scene";

class TruckSimulatorGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: TruckSimulatorScene;

  constructor(shell: GameShell) {
    this.scene = new TruckSimulatorScene(shell);
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.scene.toggleHelp();
  }

  destroy(): void {}
}

export const truckSimulatorGame: GameDefinition = {
  meta: {
    id: "truck-simulator",
    name: "Truck Simulator",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Drive a truck, pick up cargo and deliver it to the destination before the timer runs out. 100 handcrafted levels, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "Lv 1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "cargo", label: "CARGO", initial: "0/1" },
      { key: "time", label: "TIME", initial: "0:00" },
    ],
    pad: { dpad: true },
    pixelArt: true,
  },
  create({ shell }) {
    return new TruckSimulatorGame(shell);
  },
};

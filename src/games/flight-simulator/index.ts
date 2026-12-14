import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { FlightSimulatorScene } from "./scene";

class FlightSimulatorGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: FlightSimulatorScene;

  constructor(shell: GameShell) {
    this.scene = new FlightSimulatorScene(shell);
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

  cheats(): void {
    this.scene.toggleLevels();
  }

  destroy(): void {}
}

export const flightSimulatorGame: GameDefinition = {
  meta: {
    id: "flight-simulator",
    name: "Flight Simulator",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Fly through clouds and birds, reach the target distance before time runs out. 100 handcrafted missions, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "unlocked", label: "UNLOCKED", initial: "Lv 1" },
      { key: "distance", label: "DISTANCE", initial: "0 m" },
      { key: "target", label: "TARGET", initial: "0 m" },
      { key: "time", label: "TIME", initial: "0s" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "up", label: "\u25b2" },
        { id: "down", label: "\u25bc" },
      ],
    },
  },
  create({ shell }) {
    return new FlightSimulatorGame(shell);
  },
};

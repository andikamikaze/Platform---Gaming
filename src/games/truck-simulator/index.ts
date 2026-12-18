import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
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

  /** Pause-menu Restart: tow the rig back to the depot (costs a tow fee). */
  restart(): void {
    this.scene.requestTow();
  }

  newGame(): void {
    this.scene.requestNewCareer();
  }

  help(): void {
    this.scene.toggleHelp();
  }

  cheats(): void {
    this.scene.openCheats();
  }

  /** The career has no discrete levels. */
  cheatLevels(): CheatLevelNav | null {
    return null;
  }

  destroy(): void {
    this.scene.dispose();
  }
}

export const truckSimulatorGame: GameDefinition = {
  meta: {
    id: "truck-simulator",
    name: "Truck Simulator",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Open-world trucking career: haul cargo from warehouses to industries across three interconnected cities. Manage fuel, damage, weather, fatigue, tolls and your company.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "money", label: "UANG", initial: "Rp0" },
      { key: "rep", label: "REPUTASI", initial: "0" },
      { key: "cargo", label: "KARGO", initial: "-" },
      { key: "clock", label: "JAM", initial: "06:00" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "interact", label: "Aksi", variant: "primary" },
        { id: "brake", label: "Rem" },
        { id: "map", label: "Peta" },
      ],
    },
  },
  create({ shell }) {
    return new TruckSimulatorGame(shell);
  },
};

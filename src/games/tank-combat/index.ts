import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { TankCombatScene } from "./scene";

class TankCombatGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: TankCombatScene;

  constructor(shell: GameShell, mainMenu?: MainMenuHost) {
    this.scene = new TankCombatScene(shell, () => mainMenu?.show());
    this.scenes = [this.scene];
  }

  menu(): GameMenuData {
    return this.scene.menuData();
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.scene.help();
  }

  cheats(): void {
    this.scene.cheats();
  }

  destroy(): void {}
}

export const tankCombatGame: GameDefinition = {
  meta: {
    id: "tank-combat",
    name: "Tank Combat",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Artillery tank duel: pick a tank, arc shells across the battlefield and clear 100 curated campaign levels, then roll into the endless 101+ generator.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "tank", label: "TANK", initial: "\u2014" },
      { key: "hp", label: "HULL", initial: "0" },
      { key: "fuel", label: "FUEL", initial: "100%" },
      { key: "enemies", label: "FOES", initial: "0" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Pick a tank" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "end", label: "End" },
      ],
    },
  },
  create({ shell, mainMenu }) {
    return new TankCombatGame(shell, mainMenu);
  },
};

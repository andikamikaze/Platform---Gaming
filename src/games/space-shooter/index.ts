import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { SpaceShooterScene } from "./scene";

class SpaceShooterGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: SpaceShooterScene;

  constructor(shell: GameShell, mainMenu?: MainMenuHost) {
    this.scene = new SpaceShooterScene(shell, () => mainMenu?.show());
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

  newGame(): void {
    this.scene.newGame();
  }

  help(): void {
    this.scene.toggleHelp();
  }

  guide(): void {
    this.scene.guide();
  }

  cheats(): void {
    this.scene.toggleCheats();
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}
}

export const spaceShooterGame: GameDefinition = {
  meta: {
    id: "space-shooter",
    name: "Space Shooter",
    category: "action",
    catLabel: "Action",
    description:
      "Vertical shooter: clear 100 handcrafted drone sectors, destroy the flagship and survive the endless 101+ campaign. Solo or VS Bot.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "hp", label: "HULL", initial: "100" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell, mainMenu }) {
    return new SpaceShooterGame(shell, mainMenu);
  },
};

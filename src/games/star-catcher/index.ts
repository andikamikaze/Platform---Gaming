import type { GameDefinition, GameInstance, GameMenuData, MainMenuHost } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { StarCatcherScene } from "./scene";

class StarCatcherGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: StarCatcherScene;

  constructor(shell: GameShell, mainMenu?: MainMenuHost) {
    this.scene = new StarCatcherScene(shell, () => mainMenu?.show());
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

  cheats(): void {
    this.scene.toggleCheats();
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
  }

  destroy(): void {}
}

export const starCatcherGame: GameDefinition = {
  meta: {
    id: "star-catcher",
    name: "Star Catcher",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Fly the rocket, catch twinkling stars and dodge asteroids. 100 handcrafted missions, endless 101+. Solo or race vs bot.",
    modes: ["solo", "soloBot"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "stars", label: "STARS", initial: "0/10" },
      { key: "hull", label: "HULL", initial: "3/3" },
      { key: "time", label: "TIME", initial: "48s" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "boost", label: "BOOST", variant: "primary" },
        { id: "fire", label: "FIRE", variant: "ghost" },
      ],
    },
  },
  create({ shell, mainMenu }) {
    return new StarCatcherGame(shell, mainMenu);
  },
};

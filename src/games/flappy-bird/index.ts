import type { GameDefinition, GameInstance, GameMenuData } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { FlappyBirdScene } from "./scene";

class FlappyBirdGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: FlappyBirdScene;

  constructor(shell: GameShell, mainMenu?: { show(): void }) {
    this.scene = new FlappyBirdScene(shell, () => mainMenu?.show());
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

export const flappyBirdGame: GameDefinition = {
  meta: {
    id: "flappy-bird",
    name: "Flappy Bird",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "One-button flight: flap through the pipe gaps, chase medals and clear 100 handcrafted levels plus endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "medal", label: "MEDAL", initial: "-" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [{ id: "flap", label: "FLAP", variant: "primary", icon: "feather" }],
    },
  },
  create({ shell, mainMenu }) {
    return new FlappyBirdGame(shell, mainMenu);
  },
};

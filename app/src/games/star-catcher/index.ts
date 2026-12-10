import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { StarCatcherScene } from "./scene";

class StarCatcherGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: StarCatcherScene;

  constructor(shell: GameShell) {
    this.scene = new StarCatcherScene(shell);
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
    this.scene.toggleCheats();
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
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "stars", label: "STARS", initial: "0/10" },
      { key: "hull", label: "HULL", initial: "3/3" },
      { key: "time", label: "TIME", initial: "48s" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: { dpad: true },
  },
  create({ shell }) {
    return new StarCatcherGame(shell);
  },
};

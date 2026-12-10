import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { SpaceInvadersScene } from "./scene";

class SpaceInvadersGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: SpaceInvadersScene;

  constructor(shell: GameShell) {
    this.scene = new SpaceInvadersScene(shell);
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

export const spaceInvadersGame: GameDefinition = {
  meta: {
    id: "space-invaders",
    name: "Space Invaders",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Formation shooter: clear 100 handcrafted invader formations, then endless 101+. Solo, VS Bot or 2P local.",
    modes: ["solo", "soloBot", "local"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "lives", label: "LIVES", initial: "\u2665\u2665\u2665" },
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
  create({ shell }) {
    return new SpaceInvadersGame(shell);
  },
};

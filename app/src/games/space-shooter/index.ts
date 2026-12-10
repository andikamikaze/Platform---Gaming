import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { SpaceShooterScene } from "./scene";

class SpaceShooterGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: SpaceShooterScene;

  constructor(shell: GameShell) {
    this.scene = new SpaceShooterScene(shell);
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
  create({ shell }) {
    return new SpaceShooterGame(shell);
  },
};

import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { SproutDefenseScene } from "./scene";

class SproutDefenseGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: SproutDefenseScene;

  constructor(shell: GameShell) {
    this.scene = new SproutDefenseScene(shell);
    this.scenes = [this.scene];
  }

  pause(paused: boolean): void {
    this.scene.setPaused(paused);
  }

  restart(): void {
    this.scene.restartLevel();
  }

  help(): void {
    this.scene.openHelp();
  }

  cheats(): void {
    this.scene.openCheats();
  }

  destroy(): void {}
}

/**
 * Sprout Defense - lane defense (plants vs zombies).
 * 100 handcrafted campaign levels from the legacy game, endless 101+, a
 * seeded random mode, versus bot and local 2 players.
 */
export const sproutDefenseGame: GameDefinition = {
  meta: {
    id: "sprout-defense",
    name: "Sprout Defense",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Plant shooters, sun blooms and walls across 9 columns of lanes to stop zombie waves. Campaign 100 + endless 101+, random seeds, versus bot and 2 players.",
    modes: ["solo", "soloBot", "local"],
    layouts: ["single"],
    maxPlayers: 2,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "sun", label: "SUN", initial: "150" },
      { key: "brains", label: "BRAINS", initial: "-" },
      { key: "wave", label: "WAVE", initial: "0/0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "act", label: "ACT", variant: "primary" },
        { id: "next", label: "NEXT" },
        { id: "prev", label: "PREV" },
      ],
    },
  },
  create({ shell }) {
    return new SproutDefenseGame(shell);
  },
};

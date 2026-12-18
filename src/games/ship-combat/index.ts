/*
 * Ship Combat - arcade naval battle migrated from Gaming/ship-combat.js.
 * Campaign progress is stored under gamespace.v2.ship-combat; the legacy
 * shipCombatCampaignV1 / shipCombatBest keys are intentionally ignored.
 */
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameDefinition, GameInstance } from "../../engine/types";
import type { GameShell } from "../../shell/GameShell";
import { ShipCombatScene } from "./scene";

class ShipCombatGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: ShipCombatScene;

  constructor(shell: GameShell) {
    this.scene = new ShipCombatScene(shell);
    this.scenes = [this.scene];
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

export const shipCombatGame: GameDefinition = {
  meta: {
    id: "ship-combat",
    name: "Ship Combat",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Pick a ship, set sail from port and sink raider waves on a side-scrolling sea. 100 handcrafted missions, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "hull", label: "HULL", initial: "110/110" },
      { key: "special", label: "SPECIAL", initial: "Ready" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "special", label: "Special" },
      ],
    },
  },
  create({ shell }) {
    return new ShipCombatGame(shell);
  },
};

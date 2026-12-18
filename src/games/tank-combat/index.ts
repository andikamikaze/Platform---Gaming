import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { TankCombatScene } from "./scene";

class TankCombatGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: TankCombatScene;

  constructor(shell: GameShell) {
    this.scene = new TankCombatScene(shell);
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
    this.scene.help();
  }

  cheats(): void {
    this.scene.cheats();
  }

  cheatLevels(): CheatLevelNav {
    return this.scene.cheatLevels();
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
      "Realtime artillery tank duel: pick a tank, dodge incoming shells and clear 100 curated campaign levels, then roll into the endless 101+ generator.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "tank", label: "TANK", initial: "\u2014" },
      { key: "hp", label: "HULL", initial: "0" },
      { key: "shells", label: "SHELLS", initial: "0" },
      { key: "enemies", label: "FOES", initial: "0" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "status", label: "STATUS", initial: "Pick a tank" },
    ],
    pad: {
      dpad: true,
      actions: [{ id: "fire", label: "Fire", variant: "primary" }],
    },
  },
  create({ shell }) {
    return new TankCombatGame(shell);
  },
};

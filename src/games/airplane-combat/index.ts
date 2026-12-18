import type { GameDefinition, GameInstance } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import type { GameShell } from "../../shell/GameShell";
import { AirplaneCombatScene } from "./scene";

class AirplaneCombatGame implements GameInstance {
  readonly scenes: GameInstance["scenes"];
  private readonly scene: AirplaneCombatScene;

  constructor(shell: GameShell) {
    this.scene = new AirplaneCombatScene(shell);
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

export const airplaneCombatGame: GameDefinition = {
  meta: {
    id: "airplane-combat",
    name: "Airplane Combat",
    category: "arcade",
    catLabel: "Arcade",
    description:
      "Side-scrolling air combat: 100 handcrafted missions, weather themes, bullet-hell bosses, flares and power-ups, then endless 101+.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "hp", label: "HULL", initial: "95" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "left", label: "LEFT", initial: "0" },
      { key: "ammo", label: "ORD", initial: "6" },
      { key: "combo", label: "COMBO", initial: "x1" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "special", label: "ORD", variant: "ghost" },
        { id: "bomb", label: "BOMB", variant: "ghost" },
        { id: "flare", label: "FLR", variant: "ghost" },
        { id: "fire", label: "FIRE", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    return new AirplaneCombatGame(shell);
  },
};

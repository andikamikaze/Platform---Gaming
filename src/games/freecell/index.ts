import type { GameDefinition, GameInstance, GameServices } from "../../engine/types";
import { FreeCellScene } from "./scene";

export const freecellGame: GameDefinition = {
  meta: {
    id: "freecell",
    name: "FreeCell",
    category: "cards",
    catLabel: "Cards",
    description: "Solvable deals. A focused single-player card classic.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "deal", label: "DEAL", initial: "\u2013" },
      { key: "moves", label: "MOVES", initial: "0" },
      { key: "home", label: "HOME", initial: "0/52" },
      { key: "best", label: "BEST", initial: "\u2013" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "select", label: "OK", variant: "primary" },
        { id: "hint", label: "Hint" },
        { id: "auto", label: "Auto" },
      ],
    },
  },
  create({ shell }: GameServices): GameInstance {
    const scene = new FreeCellScene(shell);
    return {
      scenes: [scene],
      pause: (paused) => scene.setPaused(paused),
      restart: () => scene.restartLevel(),
      newGame: () => scene.newGame(),
      help: () => scene.showHelp(),
      cheats: () => scene.showCheats(),
      cheatLevels: () => scene.cheatLevels(),
      destroy: () => scene.dispose(),
    };
  },
};

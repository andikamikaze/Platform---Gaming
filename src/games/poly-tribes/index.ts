import type { GameDefinition } from "../../engine/types";
import type { CheatLevelNav } from "../../shell/CheatMenu";
import { PolyTribesScene } from "./scene";

/**
 * Poly Tribes - turn-based tribe conquest against the bot.
 * 100 handcrafted campaign levels from the legacy game, endless maps after.
 */
export const polyTribesGame: GameDefinition = {
  meta: {
    id: "poly-tribes",
    name: "Poly Tribes",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Explore a fogged map, gather stars, research tech, train units and capture the rival capital. 100 campaign levels plus endless maps.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "turn", label: "TURN", initial: "1" },
      { key: "stars", label: "STARS", initial: "0" },
      { key: "income", label: "INCOME", initial: "+0" },
      { key: "cities", label: "CITIES", initial: "0" },
      { key: "units", label: "UNITS", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "next", label: "NEXT" },
        { id: "hint", label: "HINT", variant: "ghost" },
        { id: "tech", label: "TECH" },
        { id: "city", label: "CITY" },
        { id: "zoom", label: "ZOOM", variant: "ghost" },
        { id: "end", label: "END", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    const scene = new PolyTribesScene(shell);
    return {
      scenes: [scene],
      pause: (paused) => scene.setPaused(paused),
      restart: () => scene.restartLevel(),
      newGame: () => scene.newGame(),
      help: () => scene.openHelp(),
      cheats: () => scene.openCheats(),
      cheatLevels: (): CheatLevelNav => scene.cheatLevels(),
      destroy: () => scene.dispose(),
    };
  },
};

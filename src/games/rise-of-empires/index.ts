import type { GameDefinition } from "../../engine/types";
import { RiseOfEmpiresScene } from "./scene";

/**
 * Rise of Empires - turn-based empire duel against the bot.
 * 100 handcrafted campaign levels from the legacy game, endless maps after.
 * The scene renders through the shared pixel kit, so the shell switches to
 * nearest-neighbour scaling for crisp pixels.
 */
export const riseOfEmpiresGame: GameDefinition = {
  meta: {
    id: "rise-of-empires",
    name: "Rise of Empires",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Build your city, train armies, claim the map and raze the enemy town. 100 campaign levels plus endless skirmishes.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "round", label: "ROUND", initial: "1" },
      { key: "food", label: "FOOD", initial: "400" },
      { key: "wood", label: "WOOD", initial: "400" },
      { key: "stone", label: "STONE", initial: "200" },
      { key: "gold", label: "GOLD", initial: "50" },
      { key: "army", label: "ARMY", initial: "16" },
      { key: "hp", label: "HP", initial: "100" },
      { key: "enemy", label: "ENEMY", initial: "100" },
      { key: "wounded", label: "WOUNDED", initial: "0" },
      { key: "status", label: "STATUS", initial: "Ready" },
      { key: "best", label: "WINS", initial: "0" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "A" },
        { id: "back", label: "B" },
        { id: "end", label: "End", variant: "primary" },
        { id: "hint", label: "Hint", variant: "ghost" },
        { id: "map", label: "Map" },
        { id: "city", label: "City" },
      ],
    },
  },
  create({ shell }) {
    const scene = new RiseOfEmpiresScene(shell);
    return {
      scenes: [scene],
      pause: (paused) => scene.setPaused(paused),
      restart: () => scene.restartLevel(),
      newGame: () => scene.newGame(),
      help: () => scene.openHelp(),
      cheats: () => scene.openCheats(),
      cheatLevels: () => scene.cheatLevels(),
      destroy: () => scene.dispose(),
    };
  },
};

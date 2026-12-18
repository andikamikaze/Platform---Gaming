import type { GameDefinition } from "../../engine/types";
import { HexaPolisScene } from "./scene";

/**
 * Hexa Polis - fogged hex conquest against the bot.
 * 100 handcrafted campaign levels from the legacy game, endless maps after 100.
 */
export const hexaPolisGame: GameDefinition = {
  meta: {
    id: "hexa-polis",
    name: "Hexa Polis",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Explore a fogged hex realm, grow your cities and capture the enemy capital. 100 campaign levels plus endless maps.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "turn", label: "TURN", initial: "1" },
      { key: "gold", label: "GOLD", initial: "0" },
      { key: "income", label: "INCOME", initial: "+0" },
      { key: "units", label: "UNITS", initial: "0" },
      { key: "cities", label: "CITIES", initial: "0" },
      { key: "score", label: "SCORE", initial: "0" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "ok", label: "OK" },
        { id: "cycle", label: "NEXT" },
        { id: "hint", label: "HINT", variant: "ghost" },
        { id: "end", label: "END", variant: "primary" },
      ],
    },
  },
  create({ shell }) {
    const scene = new HexaPolisScene(shell);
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

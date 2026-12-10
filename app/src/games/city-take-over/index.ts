import type { GameDefinition } from "../../engine/types";
import { CityTakeOverScene } from "./scene";

/**
 * City Take Over - 1v1 real-time conquest duel against the bot.
 * 100 handcrafted campaign levels from the legacy game, endless maps after.
 */
export const cityTakeOverGame: GameDefinition = {
  meta: {
    id: "city-take-over",
    name: "City Take Over",
    category: "strategy",
    catLabel: "Strategy",
    description: "Duel 1v1: grow your cities, upgrade them, and wipe the rival off the map.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1" },
      { key: "map", label: "MAP", initial: "Boot Camp" },
      { key: "you", label: "YOU", initial: "1c \u00b7 25u" },
      { key: "rival", label: "RIVAL", initial: "1c \u00b7 10u" },
      { key: "time", label: "TIME", initial: "0s" },
      { key: "first", label: "FIRST", initial: "-" },
      { key: "best", label: "BEST", initial: "\u2013" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: false,
      actions: [
        { id: "cycle", label: "Next" },
        { id: "recruit", label: "+12" },
        { id: "upgrade", label: "Up" },
        { id: "send", label: "Send", variant: "primary" },
        { id: "pct", label: "50%" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    const scene = new CityTakeOverScene(shell);
    return {
      scenes: [scene],
      pause: (paused) => scene.setPaused(paused),
      restart: () => scene.restartLevel(),
      help: () => scene.openHelp(),
      cheats: () => scene.openCheats(),
      destroy: () => scene.dispose(),
    };
  },
};

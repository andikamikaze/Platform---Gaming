import type { GameDefinition } from "../../engine/types";
import { MiniGtaScene } from "./scene";

/**
 * GTA - open-world driving, shooting and mission campaign.
 * 100 legacy campaign levels plus the deterministic endless generator 101+.
 */
export const miniGtaGame: GameDefinition = {
  meta: {
    id: "gta",
    name: "GTA",
    category: "action",
    catLabel: "Action",
    description:
      "Drive, shoot and finish jobs across the city. 100 campaign levels plus endless jobs after 100.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    pixelArt: true,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "cash", label: "CASH", initial: "$300" },
      { key: "hp", label: "HP", initial: "100" },
      { key: "armor", label: "ARMOR", initial: "0" },
      { key: "med", label: "MED", initial: "1" },
      { key: "wanted", label: "WANTED", initial: "\u2606\u2606\u2606\u2606\u2606" },
      { key: "weapon", label: "WEAPON", initial: "Pistol 48" },
      { key: "time", label: "TIME", initial: "-" },
      { key: "objective", label: "OBJECTIVE", initial: "Meet Vinnie at the bar" },
      { key: "best", label: "BEST", initial: "\u2013" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "fire", label: "Fire", variant: "primary" },
        { id: "use", label: "Use" },
        { id: "swap", label: "Swap" },
        { id: "med", label: "Med" },
        { id: "hint", label: "Hint", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    const scene = new MiniGtaScene(shell);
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

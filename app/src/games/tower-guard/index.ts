import type { GameDefinition } from "../../engine/types";
import { TowerGuardScene } from "./scene";

/**
 * Tower Guard - tower-defense duel against the bot.
 * 100 handcrafted campaign levels from the legacy game, endless maps at 101+.
 */
export const towerGuardGame: GameDefinition = {
  meta: {
    id: "tower-guard",
    name: "Tower Guard",
    category: "strategy",
    catLabel: "Strategy",
    description:
      "Build Arrow, Frost and Cannon towers on a winding map, share lives with the rival bot and hold 8 waves. 100 campaign levels plus endless 101+.",
    modes: ["soloBot"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
    hud: [
      { key: "level", label: "LEVEL", initial: "1/100" },
      { key: "lives", label: "LIVES", initial: "12" },
      { key: "wave", label: "WAVE", initial: "0/8" },
      { key: "gold", label: "GOLD", initial: "70" },
      { key: "score", label: "SCORE", initial: "0 - 0" },
      { key: "best", label: "BEST", initial: "0" },
      { key: "map", label: "MAP", initial: "Switchback" },
      { key: "status", label: "STATUS", initial: "Ready" },
    ],
    pad: {
      dpad: true,
      actions: [
        { id: "build", label: "BUILD", variant: "primary" },
        { id: "ready", label: "READY" },
        { id: "tool", label: "TOOL" },
        { id: "hint", label: "HINT", variant: "ghost" },
      ],
    },
  },
  create({ shell }) {
    const scene = new TowerGuardScene(shell);
    return {
      scenes: [scene],
      pause: (paused) => scene.setPaused(paused),
      restart: () => scene.restartLevel(),
      help: () => scene.openHelp(),
      cheats: () => scene.openCheats(),
      destroy: () => undefined,
    };
  },
};

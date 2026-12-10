import type { GameDefinition } from "../../engine/types";
import { SmokeScene } from "./scene";

/** Dev-only game used by the audit page to verify the engine end to end. */
export const smokeGame: GameDefinition = {
  meta: {
    id: "_smoke",
    name: "Engine Smoke Test",
    category: "dev",
    catLabel: "Dev",
    description: "Phaser + Vite + TypeScript integration check: resize, input, tweens, HUD and pause.",
    modes: ["solo"],
    layouts: ["single"],
    maxPlayers: 1,
    hiddenInfo: false,
  },
  create({ shell }) {
    const scene = new SmokeScene(shell);
    return {
      scenes: [scene],
      pause: (paused) => {
        if (paused) scene.scene.pause();
        else scene.scene.resume();
      },
      restart: () => scene.scene.restart(),
      destroy: () => {},
    };
  },
};

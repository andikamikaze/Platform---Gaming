import { PhaserHost } from "../../engine/PhaserHost";
import type { GameInstance } from "../../engine/types";
import { smokeGame } from "../../games/_smoke";
import { GameShell } from "../../shell/GameShell";
import { navigate } from "../router";
import type { Page } from "./types";

export function createSmokePage(): Page {
  const host = new PhaserHost();
  let instance: GameInstance | null = null;

  const shell = new GameShell({
    title: smokeGame.meta.name,
    categoryLabel: "Dev",
    layout: "single",
    playerCount: 1,
    pad: {
      dpad: true,
      actions: [
        { id: "a", label: "A", variant: "primary" },
        { id: "b", label: "B" },
      ],
    },
    chips: [
      { key: "level", label: "LEVEL", value: "1" },
      { key: "score", label: "SCORE", value: "0" },
    ],
    onExit: () => navigate("/audit"),
    onPause: (paused) => instance?.pause?.(paused),
    onRestart: () => instance?.restart?.(),
  });

  instance = smokeGame.create({ shell });
  const created = instance;

  return {
    el: shell.root,
    mounted() {
      // Phaser measures its parent, so it must run after the shell is in the DOM.
      host.mount({ parent: shell.stage, scenes: created.scenes });
    },
    destroy() {
      host.destroy();
      instance?.destroy();
      shell.destroy();
    },
  };
}

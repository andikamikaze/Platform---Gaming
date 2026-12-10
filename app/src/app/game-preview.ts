import { PhaserHost } from "../engine/PhaserHost";
import type { GameInstance, GameMeta } from "../engine/types";
import { GAME_LOADERS } from "../games/registry";
import { GameShell } from "../shell/GameShell";

/**
 * A game mounted in a reusable shell + Phaser host. Shared by the play route
 * and the audit workspace so both behave exactly the same.
 */
export interface GamePreview {
  id: string;
  meta: GameMeta;
  el: HTMLElement;
  shell: GameShell;
  host: PhaserHost;
  instance: GameInstance;
  /** Starts Phaser; call after `el` is attached to the document. */
  mount(): void;
  destroy(): void;
}

export interface GamePreviewOptions {
  onExit?: () => void;
}

export async function createGamePreview(
  id: string,
  options: GamePreviewOptions = {},
): Promise<GamePreview | null> {
  const loader = GAME_LOADERS[id];
  if (!loader) return null;

  const definition = await loader();
  const { meta } = definition;
  const host = new PhaserHost();
  let instance: GameInstance | null = null;

  const shell = new GameShell({
    title: meta.name,
    categoryLabel: meta.catLabel,
    hiddenInfo: meta.hiddenInfo,
    layout: meta.layouts[0] ?? "single",
    playerCount: meta.maxPlayers,
    players: Array.from({ length: meta.maxPlayers }, (_, index) => ({ name: `P${index + 1}` })),
    chips: meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: meta.pad ?? null,
    onExit: options.onExit,
    onPause: (paused) => instance?.pause?.(paused),
    onRestart: () => instance?.restart?.(),
    onHelp: () => instance?.help?.(),
    onCheats: () => instance?.cheats?.(),
  });

  instance = definition.create({ shell });
  const created = instance;
  let mounted = false;

  return {
    id,
    meta,
    el: shell.root,
    shell,
    host,
    instance: created,
    mount() {
      if (mounted) return;
      mounted = true;
      host.mount({ parent: shell.stage, scenes: created.scenes });
    },
    destroy() {
      host.destroy();
      created.destroy();
      shell.destroy();
    },
  };
}

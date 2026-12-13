import type { RoomContext, RoomPlayer } from "../core/rooms/types";
import { leaveActiveRoom } from "../core/stores/room";
import { PhaserHost } from "../engine/PhaserHost";
import type { GameInstance, GameMeta } from "../engine/types";
import { GAME_LOADERS } from "../games/registry";
import { GameShell, type RoomLobbyPlayer } from "../shell/GameShell";

/**
 * A game mounted in a reusable shell + Phaser host. Shared by the play route
 * and the preview workspace so both behave exactly the same.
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
  /** Set when the match was opened from a private room. */
  room?: RoomContext;
}

function lobbyPlayers(players: RoomPlayer[]): RoomLobbyPlayer[] {
  return players.map((player) => ({
    name: player.name,
    seat: player.seat,
    role: player.role,
  }));
}

export async function createGamePreview(
  id: string,
  options: GamePreviewOptions = {},
): Promise<GamePreview | null> {
  const loader = GAME_LOADERS[id];
  if (!loader) return null;

  const definition = await loader();
  const { meta } = definition;
  const room = options.room;
  const host = new PhaserHost();
  let instance: GameInstance | null = null;

  const shell = new GameShell({
    title: meta.name,
    categoryLabel: meta.catLabel,
    hiddenInfo: meta.hiddenInfo,
    layout: meta.layouts[0] ?? "single",
    playerCount: room?.maxPlayers ?? meta.maxPlayers,
    players: Array.from({ length: room?.maxPlayers ?? meta.maxPlayers }, (_, index) => ({
      name: room?.players().find((player) => player.seat === index)?.name ?? `P${index + 1}`,
    })),
    chips: meta.hud?.map((chip) => ({ key: chip.key, label: chip.label, value: chip.initial })),
    pad: meta.pad ?? null,
    onExit: options.onExit,
    onPause: (paused) => instance?.pause?.(paused),
    onRestart: () => instance?.restart?.(),
    onHelp: () => instance?.help?.(),
    onCheats: () => instance?.cheats?.(),
    room: room
      ? {
          code: room.code,
          seat: room.seat,
          isHost: room.isHost,
          players: lobbyPlayers(room.players()),
          onStart: () => instance?.startRoom?.(),
          onLeave: () => {
            void leaveActiveRoom().finally(() => options.onExit?.());
          },
        }
      : null,
  });

  const stopPlayers = room?.onPlayers((players) => shell.setRoomPlayers(lobbyPlayers(players)));
  // Guests have no Start button, so their lobby must close when the host
  // publishes the opening state.
  const stopLobby = room?.onState(() => shell.hideRoomLobby());
  instance = definition.create(room ? { shell, room } : { shell });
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
      stopPlayers?.();
      stopLobby?.();
      host.destroy();
      created.destroy();
      shell.destroy();
    },
  };
}
